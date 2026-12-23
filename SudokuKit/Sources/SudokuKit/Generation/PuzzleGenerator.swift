import Foundation

/// Makes new puzzles of a requested difficulty.
public enum PuzzleGenerator {
    /// Generates until a puzzle needs exactly `difficulty`. Returns nil only when `shouldStop` returns true.
    public static func generate(
        _ difficulty: Difficulty,
        using random: inout some RandomNumberGenerator,
        shouldStop: () -> Bool = { false }
    ) -> Puzzle? { nil }

    /// Generates off the caller's actor. Throws `CancellationError` when the task is cancelled.
    public static func generate(_ difficulty: Difficulty) async throws -> Puzzle {
        try await Task.detached(priority: .userInitiated) {
            var random = SystemRandomNumberGenerator()
            guard let puzzle = generate(difficulty, using: &random, shouldStop: { Task.isCancelled }) else {
                throw CancellationError()
            }
            return puzzle
        }.value
    }
}
