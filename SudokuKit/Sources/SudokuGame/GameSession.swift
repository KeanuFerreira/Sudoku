import Foundation
import Observation
import SudokuKit

/// Things the player can choose.
public struct GameSettings: Codable, Hashable, Sendable {
    public enum MistakeFeedback: String, Codable, CaseIterable, Identifiable, Sendable {
        /// Mark a digit as soon as it differs from the solution.
        case instant
        /// Mark only digits that repeat in a row, column or box.
        case conflicts
        case never
        public var id: String { rawValue }
    }

    public var mistakeFeedback = MistakeFeedback.instant
    public var cleansNotes = true
    public var highlightsPeers = true
    public var showsTimer = true
    public var hapticsEnabled = true

    public init() {}

    /// Missing keys fall back to defaults, so new settings never invalidate saved ones.
    public init(from decoder: any Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        mistakeFeedback = (try? container.decode(MistakeFeedback.self, forKey: .mistakeFeedback)) ?? .instant
        cleansNotes = (try? container.decode(Bool.self, forKey: .cleansNotes)) ?? true
        highlightsPeers = (try? container.decode(Bool.self, forKey: .highlightsPeers)) ?? true
        showsTimer = (try? container.decode(Bool.self, forKey: .showsTimer)) ?? true
        hapticsEnabled = (try? container.decode(Bool.self, forKey: .hapticsEnabled)) ?? true
    }
}

/// How one cell should look. The view only turns this into colors and text.
public struct CellDisplay: Hashable, Sendable {
    public enum Background: Hashable, Sendable {
        case plain
        /// Shares a row, column or box with the selected cell.
        case peer
        /// Holds the same digit as the selected cell or the digit in hand.
        case sameDigit
        case selected
        /// Part of the area a tip talks about.
        case tipArea
        /// Part of the pattern a tip explains.
        case tipPattern
        /// Where the tip says a digit goes.
        case tipTarget
        /// Blocks what the player just tried.
        case blocking
    }

    public var digit: Int?
    public var isGiven = false
    public var isWrong = false
    public var notes = DigitSet()
    public var background = Background.plain
    /// Notes that match the digit in focus.
    public var focusedNote: Int?
    public var tipKeyNotes = DigitSet()
    public var tipOtherNotes = DigitSet()
    public var tipRemovedNotes = DigitSet()
    /// The digit a tip wants here, drawn as a preview.
    public var tipDigit: Int?

    public init() {}
}

/// Something that just happened, for haptics, sound and VoiceOver. `id` changes every time.
public struct GameEvent: Hashable, Sendable {
    public enum Kind: Hashable, Sendable {
        case placed, noted, erased, mistake, blocked, digitCompleted, tipShown, solved
    }
    public let kind: Kind
    public let id: Int
}

public enum MoveDirection: Sendable { case up, down, left, right }

/// One game on screen: selection, digit in hand, notes mode, tips and the clock.
///
/// Two ways to enter digits work side by side, without a setting:
/// - pick a cell (or drag across several), then tap digits;
/// - with nothing selected, tap a digit to take it in hand, then tap or drag over cells.
@MainActor @Observable
public final class GameSession {
    public private(set) var game: Game
    public var settings: GameSettings

    public private(set) var selection: Set<Cell> = []
    /// The cell selected last: arrow keys move from here and its digit is highlighted.
    public private(set) var cursor: Cell?
    /// The digit in hand. Only set while nothing is selected.
    public private(set) var digitInHand: Int?
    public var isNotesMode = false
    public private(set) var tip: TipPresentation?
    /// Cells that ruled out the note or digit just tried. Cleared by the next action.
    public private(set) var blockingCells: Set<Cell> = []
    public private(set) var lastEvent: GameEvent?

    @ObservationIgnored private var runningSince: Date?
    @ObservationIgnored private var touch: Touch?
    @ObservationIgnored private let now: () -> Date

    private struct Touch {
        var start: Cell
        var last: Cell
        var startWasOnlySelection: Bool
        /// Set while painting a note: true adds, false removes.
        var paintsOn: Bool?
        var hasPainted = false
    }

    public init(game: Game, settings: GameSettings = GameSettings(), now: @escaping () -> Date = Date.init) {
        self.game = game
        self.settings = settings
        self.now = now
    }

    public var isSolved: Bool { game.isSolved }

    // MARK: Clock

    public var isRunning: Bool { runningSince != nil }

    public func resume() {
        guard !isSolved, runningSince == nil else { return }
        runningSince = now()
    }

    public func pause() {
        guard let start = runningSince else { return }
        game.elapsed += max(0, now().timeIntervalSince(start))
        runningSince = nil
    }

    /// Seconds played, including the stretch running now.
    public func elapsed(at date: Date) -> TimeInterval {
        game.elapsed + (runningSince.map { max(0, date.timeIntervalSince($0)) } ?? 0)
    }

    // MARK: Touching the board

    public func touchBegan(_ cell: Cell) {
        blockingCells = []
        touch = Touch(start: cell, last: cell, startWasOnlySelection: selection == [cell])
        if let digit = digitInHand {
            use(digit, on: cell)
        } else {
            select([cell], cursor: cell)
        }
    }

    public func touchMoved(to cell: Cell) {
        guard var current = touch, cell != current.last else { return }
        // A fast finger skips cells, so fill in the line between the two reports.
        let path = Self.line(from: current.last, to: cell)
        current.last = cell
        touch = current
        if let digit = digitInHand {
            if current.paintsOn != nil { paint(digit, over: path) }
        } else if !isSolved {
            select(selection.union(path), cursor: cell)
        }
    }

    public func touchEnded() {
        defer { touch = nil }
        guard let touch, digitInHand == nil else { return }
        // Tapping the selected cell again lets go of it.
        if touch.startWasOnlySelection && touch.last == touch.start && selection == [touch.start] { deselect() }
    }

    /// A complete tap, for VoiceOver and tests.
    public func tap(_ cell: Cell) {
        touchBegan(cell)
        touchEnded()
    }

    public func deselect() {
        selection = []
        cursor = nil
        blockingCells = []
    }

    /// Lets go of the selection and the digit in hand.
    public func clearFocus() {
        deselect()
        digitInHand = nil
    }

    public func moveCursor(_ direction: MoveDirection, extending: Bool = false) {
        digitInHand = nil
        blockingCells = []
        guard let from = cursor else { return select([Cell(row: 4, column: 4)], cursor: Cell(row: 4, column: 4)) }
        let (row, column) = switch direction {
        case .up: (max(0, from.row - 1), from.column)
        case .down: (min(8, from.row + 1), from.column)
        case .left: (from.row, max(0, from.column - 1))
        case .right: (from.row, min(8, from.column + 1))
        }
        let cell = Cell(row: row, column: column)
        select(extending ? selection.union([cell]) : [cell], cursor: cell)
    }

    // MARK: Entering digits

    /// Whether a digit key would write a note right now. Several selected cells always take notes.
    public var writesNotes: Bool { isNotesMode || selection.count > 1 }

    /// A digit key was used. `flipped` (a long press, or Shift on a keyboard) does the opposite of the current mode.
    public func press(_ digit: Int, flipped: Bool = false) {
        guard !isSolved else { return }
        blockingCells = []
        if selection.isEmpty {
            if flipped { isNotesMode.toggle() }
            digitInHand = digitInHand == digit && !flipped ? nil : digit
        } else if selection.count > 1 || isNotesMode != flipped {
            toggleNote(digit, in: selection)
        } else if let cell = selection.first {
            write(digit, in: cell)
        }
    }

    /// Digits already noted in every selected cell that could take them, so the keypad can show them as on.
    public var notedDigits: DigitSet {
        DigitSet((1...9).filter { digit in
            let cells = game.notableCells(for: digit, in: selection)
            return !cells.isEmpty && cells.allSatisfy { game.notes(in: $0).contains(digit) }
        })
    }

    public func erase() {
        guard !isSolved, !selection.isEmpty else { return }
        blockingCells = []
        if game.erase(selection) { finishChange(.erased) }
    }

    public var canErase: Bool {
        !isSolved && selection.contains { !game.isGiven($0) && (game[$0] != nil || !game.notes(in: $0).isEmpty) }
    }

    public func fillNotes() { if !isSolved, game.fillNotes() { finishChange(.noted) } }
    public func clearNotes() { if !isSolved, game.clearNotes() { finishChange(.erased) } }
    public func undo() { if !isSolved, game.undo() { finishChange(nil) } }
    public func redo() { if !isSolved, game.redo() { finishChange(nil) } }

    public func restart() {
        runningSince = nil
        game.restart()
        clearFocus()
        tip = nil
        isNotesMode = false
        resume()
    }

    private func use(_ digit: Int, on cell: Cell) {
        guard !isSolved else { return }
        if let present = game[cell] {
            if present != digit { digitInHand = present } // Pick up the digit that was tapped instead.
            else if !game.isGiven(cell), !isNotesMode, game.erase([cell]) { finishChange(.erased) }
        } else if isNotesMode {
            touch?.paintsOn = !game.notes(in: cell).contains(digit)
            paint(digit, over: [cell])
            if touch?.hasPainted == false { reportBlocked(digit, in: [cell]) }
        } else {
            write(digit, in: cell)
        }
    }

    private func paint(_ digit: Int, over cells: [Cell]) {
        guard let isOn = touch?.paintsOn else { return }
        if game.setNote(digit, on: isOn, in: cells, joiningLast: touch?.hasPainted ?? false) {
            touch?.hasPainted = true
            finishChange(.noted)
        }
    }

    private func toggleNote(_ digit: Int, in cells: Set<Cell>) {
        let targets = game.notableCells(for: digit, in: cells)
        let allOn = !targets.isEmpty && targets.allSatisfy { game.notes(in: $0).contains(digit) }
        // Notes left over from before a neighbor was filled can still be removed.
        let leftovers = cells.filter { game.notes(in: $0).contains(digit) }
        if targets.isEmpty && leftovers.isEmpty { return reportBlocked(digit, in: cells) }
        if game.setNote(digit, on: !(allOn || targets.isEmpty), in: cells) { finishChange(.noted) }
    }

    private func write(_ digit: Int, in cell: Cell) {
        guard !game.isGiven(cell) else { return report(.blocked) }
        if game[cell] == digit {
            if game.erase([cell]) { finishChange(.erased) }
            return
        }
        let isWrong = digit != game.puzzle.solution[cell]
        // When mistakes are marked at once the player will take this digit back, so leave the notes alone.
        let marksWrong = isWrong && settings.mistakeFeedback == .instant
        guard game.place(digit, in: cell, cleanNotes: settings.cleansNotes && !marksWrong) else { return }
        finishChange(marksWrong ? .mistake : game.remaining(digit) == 0 ? .digitCompleted : .placed)
        if game.remaining(digit) == 0 && digitInHand == digit { digitInHand = nil }
    }

    private func reportBlocked(_ digit: Int, in cells: Set<Cell>) {
        blockingCells = Set(cells.filter { game[$0] == nil }.flatMap(\.peers).filter { game[$0] == digit })
        report(.blocked)
    }

    /// Runs after every change to the board.
    private func finishChange(_ kind: GameEvent.Kind?) {
        tip = nil
        if game.isSolved {
            pause()
            clearFocus()
            report(.solved)
            return
        }
        if let kind { report(kind) }
        // A full board that isn't solved would otherwise leave the player with no idea why.
        if game.grid.isFull && settings.mistakeFeedback != .instant { requestTip() }
    }

    private func report(_ kind: GameEvent.Kind) {
        lastEvent = GameEvent(kind: kind, id: (lastEvent?.id ?? 0) + 1)
    }

    private func select(_ cells: Set<Cell>, cursor: Cell) {
        selection = cells
        self.cursor = cursor
        digitInHand = nil
    }

    static func line(from a: Cell, to b: Cell) -> [Cell] {
        let steps = max(abs(a.row - b.row), abs(a.column - b.column))
        guard steps > 0 else { return [a] }
        return (1...steps).map { step in
            let t = Double(step) / Double(steps)
            return Cell(
                row: Int((Double(a.row) + t * Double(b.row - a.row)).rounded()),
                column: Int((Double(a.column) + t * Double(b.column - a.column)).rounded())
            )
        }
    }

    // MARK: Tips

    public func requestTip() {
        guard tip == nil, let next = Tip.next(for: game) else { return }
        clearFocus()
        tip = TipPresentation(tip: next)
        report(.tipShown)
    }

    /// The tip's main button: first shows the full tip, then performs it.
    public func advanceTip() {
        guard var current = tip else { return }
        if current.stage == .nudge {
            current.stage = .full
            tip = current
            game.tipCount += 1
        } else {
            tip = nil
            let before = game
            current.tip.apply(to: &game, cleanNotes: settings.cleansNotes)
            if game != before {
                if case .step(let step, _) = current.tip, let placed = step.placements.first {
                    select([placed.cell], cursor: placed.cell)
                }
                if case .mistakes = current.tip { finishChange(.erased) } else { finishChange(.placed) }
            }
        }
    }

    public func dismissTip() { tip = nil }

    // MARK: Showing the board

    /// The digit to highlight across the board.
    public var focusedDigit: Int? { digitInHand ?? (selection.count == 1 ? cursor.flatMap { game[$0] } : nil) }

    /// Cells to mark as wrong under the current settings.
    public var markedCells: Set<Cell> {
        switch settings.mistakeFeedback {
        case .instant: game.wrongCells
        case .conflicts: game.grid.conflicts.filter { !game.isGiven($0) }
        case .never: []
        }
    }

    /// The look of all 81 cells, in order.
    public var display: [CellDisplay] {
        let marked = markedCells, focus = focusedDigit
        return Cell.all.map { cell in
            var look = CellDisplay()
            look.digit = game[cell]
            look.isGiven = game.isGiven(cell)
            look.isWrong = marked.contains(cell)
            look.notes = game.notes(in: cell)
            if let tip {
                decorate(&look, cell, with: tip)
                return look
            }
            if let focus, look.notes.contains(focus) { look.focusedNote = focus }
            if blockingCells.contains(cell) { look.background = .blocking }
            else if selection.contains(cell) { look.background = .selected }
            else if let focus, look.digit == focus { look.background = .sameDigit }
            else if settings.highlightsPeers, selection.count == 1, let cursor, cursor.sees(cell) { look.background = .peer }
            return look
        }
    }

    private func decorate(_ look: inout CellDisplay, _ cell: Cell, with presentation: TipPresentation) {
        if presentation.houses.contains(where: { $0.contains(cell) }) { look.background = .tipArea }
        guard presentation.stage == .full else { return }
        switch presentation.tip {
        case .mistakes(let cells):
            if cells.contains(cell) { look.isWrong = true; look.background = .tipPattern }
        case .reveal(let answer):
            if answer.cell == cell { look.background = .tipTarget; look.tipDigit = answer.digit }
        case .step(let step, let board):
            if let placement = step.placements.first(where: { $0.cell == cell }) {
                look.background = .tipTarget
                look.tipDigit = placement.digit
                return
            }
            look.tipKeyNotes = DigitSet(step.keyCandidates.filter { $0.cell == cell }.map(\.digit))
            look.tipOtherNotes = DigitSet(step.otherCandidates.filter { $0.cell == cell }.map(\.digit))
            look.tipRemovedNotes = DigitSet(step.eliminations.filter { $0.cell == cell }.map(\.digit))
            let involved = look.tipKeyNotes.union(look.tipOtherNotes)
            if !involved.isEmpty { look.background = .tipPattern }
            // The player may not have written these notes, so show what the tip is talking about.
            if !involved.isEmpty || !look.tipRemovedNotes.isEmpty { look.notes = board[cell] }
        }
    }
}
