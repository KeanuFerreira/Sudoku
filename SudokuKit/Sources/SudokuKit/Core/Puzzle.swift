import Foundation

/// A generated puzzle with exactly one solution, solvable by logic alone.
public struct Puzzle: Hashable, Codable, Sendable, Identifiable {
    public var id: UUID
    public var givens: Grid
    public var solution: Grid
    public var difficulty: Difficulty

    public init(id: UUID = UUID(), givens: Grid, solution: Grid, difficulty: Difficulty) {
        self.id = id
        self.givens = givens
        self.solution = solution
        self.difficulty = difficulty
    }
}
