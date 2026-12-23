import SudokuKit

/// Help for the position on the board right now.
public enum Tip: Hashable, Sendable {
    /// Some digits are wrong; fixing them comes first.
    case mistakes([Cell])
    /// The easiest logical step, found on `board`.
    case step(Step, board: CandidateGrid)
    /// No known technique applies, so offer one digit outright.
    case reveal(CellDigit)

    /// Nil when the game is already solved.
    public static func next(for game: Game) -> Tip? {
        guard !game.isSolved else { return nil }
        let wrong = game.wrongCells
        guard wrong.isEmpty else { return .mistakes(wrong.sorted()) }

        let board = candidates(for: game)
        // Digits the rules alone can prove come before anything that leans on the player's notes.
        let plain = CandidateGrid(game.grid)
        for technique in [Technique.fullHouse, .hiddenSingle, .nakedSingle] {
            if let step = technique.firstStep(in: plain) { return .step(step, board: plain) }
        }
        if let step = LogicalSolver.nextStep(in: board) { return .step(step, board: board) }

        let easiest = game.grid.emptyCells.min { board[$0].count < board[$1].count }
        return easiest.map { .reveal(CellDigit($0, game.puzzle.solution[$0]!)) }
    }

    /// The candidates tips reason about. A player who has narrowed down a cell's notes keeps that progress,
    /// but notes that leave out the right digit (unfinished, or a slip) are ignored.
    static func candidates(for game: Game) -> CandidateGrid {
        CandidateGrid(game.grid, candidates: Cell.all.map { cell in
            let notes = game.notes(in: cell)
            guard let solution = game.puzzle.solution[cell], notes.contains(solution) else { return .all }
            return notes
        })
    }

    /// Performs the tip on the game.
    func apply(to game: inout Game, cleanNotes: Bool) {
        switch self {
        case .mistakes(let cells):
            game.erase(cells)
        case .step(let step, let board):
            if let placement = step.placements.first {
                game.place(placement.digit, in: placement.cell, cleanNotes: cleanNotes)
            } else {
                var notes: [Cell: DigitSet] = [:]
                for elimination in step.eliminations {
                    notes[elimination.cell, default: board[elimination.cell]].remove(elimination.digit)
                }
                game.setNotes(notes)
            }
        case .reveal(let answer):
            game.place(answer.digit, in: answer.cell, cleanNotes: cleanNotes)
        }
    }
}

/// A tip on screen. It opens as a nudge and gives more only when asked.
public struct TipPresentation: Hashable, Sendable {
    public enum Stage: Hashable, Sendable { case nudge, full }

    public let tip: Tip
    public internal(set) var stage: Stage = .nudge

    public var title: String {
        switch tip {
        case .mistakes: "Something doesn't fit"
        case .step(let step, _): step.technique.name
        case .reveal: "A tricky spot"
        }
    }

    public var message: String {
        switch (tip, stage) {
        case (.mistakes(let cells), .nudge):
            cells.count == 1 ? "One digit on the board is wrong." : "\(cells.count) digits on the board are wrong."
        case (.mistakes(let cells), .full):
            cells.count == 1 ? "This digit is wrong. Clear it to carry on." : "These digits are wrong. Clear them to carry on."
        case (.step(let step, _), .nudge): step.nudge
        case (.step(let step, _), .full): step.explanation
        case (.reveal, .nudge): "None of the methods in the guide helps here. You can reveal one digit to get going again."
        case (.reveal(let answer), .full): "The \(answer.digit) goes in \(answer.cell.spokenName)."
        }
    }

    /// Label for the button that moves the tip on.
    public var actionTitle: String {
        switch (tip, stage) {
        case (.mistakes, .nudge): "Show where"
        case (.mistakes, .full): "Clear them"
        case (.step, .nudge): "Show me"
        case (.step(let step, _), .full):
            if let placement = step.placements.first { "Place the \(placement.digit)" }
            else { step.eliminations.count == 1 ? "Remove 1 note" : "Remove \(step.eliminations.count) notes" }
        case (.reveal, .nudge): "Reveal a digit"
        case (.reveal(let answer), .full): "Place the \(answer.digit)"
        }
    }

    /// The technique to offer in the guide, if any.
    public var technique: Technique? {
        if case .step(let step, _) = tip { step.technique } else { nil }
    }

    /// Houses to shade now. The nudge shows the area; the full tip shows the pattern.
    public var houses: [House] {
        if case .step(let step, _) = tip { step.houses } else { [] }
    }
}
