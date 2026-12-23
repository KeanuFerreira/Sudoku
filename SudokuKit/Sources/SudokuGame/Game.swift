import Foundation
import SudokuKit

/// A puzzle being played: digits, notes and history. Pure value type; `GameSession` adds selection and tips.
public struct Game: Codable, Hashable, Sendable, Identifiable {
    /// Everything undo restores.
    struct Board: Codable, Hashable, Sendable {
        var grid: Grid
        /// 81 sets. Notes under a digit are kept so that erasing the digit brings them back.
        var notes: [DigitSet]
    }

    public let puzzle: Puzzle
    private(set) var board: Board
    private var undoStack: [Board] = []
    private var redoStack: [Board] = []

    /// Seconds played so far, not counting the stretch currently running.
    public var elapsed: TimeInterval = 0
    /// Wrong digits entered so far. Undo does not take these back.
    public private(set) var mistakeCount = 0
    /// Tips that were shown in full or applied.
    public var tipCount = 0

    public init(puzzle: Puzzle) {
        self.puzzle = puzzle
        board = Board(grid: puzzle.givens, notes: Array(repeating: DigitSet(), count: 81))
    }

    public var id: UUID { puzzle.id }
    public var difficulty: Difficulty { puzzle.difficulty }

    // MARK: Reading

    public var grid: Grid { board.grid }
    public var isSolved: Bool { board.grid == puzzle.solution }
    public var canUndo: Bool { !undoStack.isEmpty }
    public var canRedo: Bool { !redoStack.isEmpty }
    /// True once the player has changed anything.
    public var isStarted: Bool { canUndo || canRedo || elapsed > 0 }

    public subscript(cell: Cell) -> Int? { board.grid[cell] }
    public func isGiven(_ cell: Cell) -> Bool { puzzle.givens[cell] != nil }
    /// Notes showing in a cell. Empty while the cell holds a digit.
    public func notes(in cell: Cell) -> DigitSet { board.grid[cell] == nil ? board.notes[cell.index] : DigitSet() }

    /// Cells whose digit differs from the solution.
    public var wrongCells: Set<Cell> {
        Set(Cell.all.filter { board.grid[$0] != nil && board.grid[$0] != puzzle.solution[$0] })
    }

    /// How many of a digit are still to be placed, never negative.
    public func remaining(_ digit: Int) -> Int { max(0, 9 - board.grid.count(of: digit)) }

    /// Share of the cells the player had to fill that are filled, 0...1.
    public var progress: Double {
        let toFill = 81 - puzzle.givens.filledCount
        return toFill == 0 ? 1 : Double(board.grid.filledCount - puzzle.givens.filledCount) / Double(toFill)
    }

    // MARK: Changing

    /// Writes a digit. Returns false when nothing changed (a given, or the digit was already there).
    /// - Parameter cleanNotes: also remove the digit from the notes of every cell that sees this one.
    @discardableResult
    public mutating func place(_ digit: Int, in cell: Cell, cleanNotes: Bool) -> Bool {
        guard !isGiven(cell) else { return false }
        let changed = change { board in
            board.grid[cell] = digit
            if cleanNotes { for peer in cell.peers { board.notes[peer.index].remove(digit) } }
        }
        if changed && digit != puzzle.solution[cell] { mistakeCount += 1 }
        return changed
    }

    /// The empty cells of `cells` where a note for `digit` makes sense, because no digit in sight rules it out.
    public func notableCells(for digit: Int, in cells: some Sequence<Cell>) -> Set<Cell> {
        Set(cells.filter { board.grid[$0] == nil && !board.grid.digitsSeen(by: $0).contains(digit) })
    }

    /// Adds or removes one note in several cells. Notes are only ever added where the digit could go.
    /// - Parameter joiningLast: fold the change into the latest undo step, for painting with one drag.
    @discardableResult
    public mutating func setNote(_ digit: Int, on isOn: Bool, in cells: some Sequence<Cell>, joiningLast: Bool = false) -> Bool {
        let targets = isOn ? notableCells(for: digit, in: cells) : Set(cells.filter { board.grid[$0] == nil })
        return change(joiningLast: joiningLast) { board in
            for cell in targets {
                if isOn { board.notes[cell.index].insert(digit) } else { board.notes[cell.index].remove(digit) }
            }
        }
    }

    /// Replaces the notes of a cell.
    @discardableResult
    public mutating func setNotes(_ notes: [Cell: DigitSet]) -> Bool {
        change { board in for (cell, digits) in notes where board.grid[cell] == nil { board.notes[cell.index] = digits } }
    }

    /// Clears digits first; when none of the cells holds a digit of the player's, clears their notes.
    @discardableResult
    public mutating func erase(_ cells: some Sequence<Cell>) -> Bool {
        let editable = cells.filter { !isGiven($0) }
        let filled = editable.filter { board.grid[$0] != nil }
        return change { board in
            if filled.isEmpty {
                for cell in editable { board.notes[cell.index] = DigitSet() }
            } else {
                for cell in filled {
                    board.grid[cell] = nil
                    // Digits placed since may have made some of the notes underneath impossible.
                    board.notes[cell.index] = board.notes[cell.index].subtracting(board.grid.digitsSeen(by: cell))
                }
            }
        }
    }

    /// Writes every possible digit into the notes of every empty cell.
    @discardableResult
    public mutating func fillNotes() -> Bool {
        change { board in
            for cell in board.grid.emptyCells {
                board.notes[cell.index] = DigitSet.all.subtracting(board.grid.digitsSeen(by: cell))
            }
        }
    }

    @discardableResult
    public mutating func clearNotes() -> Bool {
        change { board in board.notes = Array(repeating: DigitSet(), count: 81) }
    }

    @discardableResult
    public mutating func undo() -> Bool {
        guard let previous = undoStack.popLast() else { return false }
        redoStack.append(board)
        board = previous
        return true
    }

    @discardableResult
    public mutating func redo() -> Bool {
        guard let next = redoStack.popLast() else { return false }
        undoStack.append(board)
        board = next
        return true
    }

    /// Back to the givens. Time, mistakes and tips start again too.
    public mutating func restart() { self = Game(puzzle: puzzle) }

    private mutating func change(joiningLast: Bool = false, _ body: (inout Board) -> Void) -> Bool {
        var next = board
        body(&next)
        guard next != board else { return false }
        if !joiningLast || undoStack.isEmpty { undoStack.append(board) }
        redoStack.removeAll()
        board = next
        return true
    }
}
