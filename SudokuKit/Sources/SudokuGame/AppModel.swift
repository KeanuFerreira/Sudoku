import Foundation
import Observation
import SudokuKit

/// Results for one difficulty.
public struct Record: Codable, Hashable, Sendable {
    public var solved = 0
    /// Best time without tips, in seconds.
    public var bestTime: TimeInterval?
    public init() {}
}

/// Everything the app keeps between launches.
struct SavedState: Codable, Sendable {
    var game: Game?
    var settings = GameSettings()
    var records: [Difficulty: Record] = [:]
    /// Puzzles made ahead of time so that new games start at once.
    var readyPuzzles: [Difficulty: [Puzzle]] = [:]
}

/// The app's state: the current game, settings, records and puzzles in stock.
@MainActor @Observable
public final class AppModel {
    public private(set) var session: GameSession?
    public private(set) var records: [Difficulty: Record]
    public var settings: GameSettings {
        didSet {
            session?.settings = settings
            save()
        }
    }
    /// The difficulty being generated while the player waits.
    public private(set) var generating: Difficulty?
    /// The outcome of the game just finished, until the player moves on.
    public private(set) var lastResult: GameResult?

    @ObservationIgnored private var readyPuzzles: [Difficulty: [Puzzle]]
    @ObservationIgnored private let file: URL?
    @ObservationIgnored private let generate: @Sendable (Difficulty) async throws -> Puzzle
    @ObservationIgnored private var stocking: Task<Void, Never>?

    /// - Parameter file: where to keep the state; nil keeps it in memory only.
    public init(
        file: URL?,
        generate: @escaping @Sendable (Difficulty) async throws -> Puzzle = { try await PuzzleGenerator.generate($0) }
    ) {
        self.file = file
        self.generate = generate
        let saved = file.flatMap(Self.load) ?? SavedState()
        settings = saved.settings
        records = saved.records
        readyPuzzles = saved.readyPuzzles
        if let game = saved.game, !game.isSolved { session = GameSession(game: game, settings: saved.settings) }
    }

    /// The usual place for the app's data.
    public static var defaultFile: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appending(path: "sudoku.json")
    }

    /// The unfinished game to continue, if there is one.
    public var unfinishedGame: Game? { session.flatMap { $0.isSolved ? nil : $0.game } }

    // MARK: Games

    /// Starts a new game, replacing the current one. Returns false when cancelled.
    @discardableResult
    public func startGame(_ difficulty: Difficulty) async -> Bool {
        guard generating == nil else { return false }
        if var stock = readyPuzzles[difficulty], !stock.isEmpty {
            let puzzle = stock.removeFirst()
            readyPuzzles[difficulty] = stock
            begin(puzzle)
            return true
        }
        generating = difficulty
        defer { generating = nil }
        guard let puzzle = try? await generate(difficulty), !Task.isCancelled else { return false }
        begin(puzzle)
        return true
    }

    public func begin(_ puzzle: Puzzle) {
        session = GameSession(game: Game(puzzle: puzzle), settings: settings)
        lastResult = nil
        save()
    }

    /// Call when the board is solved: updates the records once.
    public func finishGame() {
        guard let session, session.isSolved, lastResult?.puzzleID != session.game.id else { return }
        let game = session.game
        var record = records[game.difficulty] ?? Record()
        record.solved += 1
        let isBest = game.tipCount == 0 && record.bestTime.map { game.elapsed < $0 } ?? true
        if isBest { record.bestTime = game.elapsed }
        records[game.difficulty] = record
        lastResult = GameResult(
            puzzleID: game.id, difficulty: game.difficulty, time: game.elapsed,
            mistakes: game.mistakeCount, tips: game.tipCount, isBestTime: isBest
        )
        save()
    }

    // MARK: Stock

    /// Makes puzzles in the background until every difficulty has one ready.
    public func stockPuzzles() {
        guard stocking == nil else { return }
        stocking = Task { [weak self, generate] in
            for difficulty in Difficulty.allCases {
                guard let self, self.readyPuzzles[difficulty, default: []].isEmpty else { continue }
                guard let puzzle = try? await generate(difficulty), !Task.isCancelled else { break }
                self.readyPuzzles[difficulty, default: []].append(puzzle)
                self.save()
            }
            self?.stocking = nil
        }
    }

    // MARK: Saving

    public func save() {
        guard let file else { return }
        let state = SavedState(game: unfinishedGame, settings: settings, records: records, readyPuzzles: readyPuzzles)
        do {
            try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            try JSONEncoder().encode(state).write(to: file, options: .atomic)
        } catch {
            assertionFailure("Could not save: \(error)")
        }
    }

    private static func load(_ file: URL) -> SavedState? {
        (try? Data(contentsOf: file)).flatMap { try? JSONDecoder().decode(SavedState.self, from: $0) }
    }
}

public struct GameResult: Hashable, Sendable {
    public var puzzleID: UUID
    public var difficulty: Difficulty
    public var time: TimeInterval
    public var mistakes: Int
    public var tips: Int
    public var isBestTime: Bool
}
