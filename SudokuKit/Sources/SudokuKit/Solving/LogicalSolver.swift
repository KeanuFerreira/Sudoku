/// Solves the way a person does, one explainable step at a time.
public enum LogicalSolver {
    /// The easiest step available, or nil when none of the known techniques applies.
    /// - Parameter limit: ignore techniques harder than this.
    public static func nextStep(in board: CandidateGrid, upTo limit: Difficulty = .master) -> Step? {
        for technique in Technique.allCases {
            if technique.difficulty > limit { return nil }
            if let step = technique.firstStep(in: board) { return step }
        }
        return nil
    }

    public struct Path: Sendable {
        public var steps: [Step] = []
        public var board: CandidateGrid
        public var isSolved: Bool { board.grid.isFull }
        /// The hardest technique used.
        public var hardest: Technique? {
            Technique.allCases.last { technique in steps.contains { $0.technique == technique } }
        }
        /// The difficulty of the hardest step; nil when logic alone did not finish the puzzle.
        public var difficulty: Difficulty? { isSolved ? steps.map(\.technique.difficulty).max() ?? .easy : nil }
    }

    /// Solves as far as the techniques allow. Stops early, unsolved, when a step harder than `limit` is needed.
    public static func solve(_ grid: Grid, upTo limit: Difficulty = .master) -> Path {
        var path = Path(board: CandidateGrid(grid))
        while !path.board.grid.isFull, let step = nextStep(in: path.board, upTo: limit) {
            path.board.apply(step)
            path.steps.append(step)
        }
        return path
    }
}

extension Technique {
    /// The first place this technique applies and achieves something, or nil.
    public func firstStep(in board: CandidateGrid) -> Step? {
        switch self {
        case .fullHouse: Singles.fullHouse(in: board)
        case .hiddenSingle: Singles.hiddenSingle(in: board)
        case .nakedSingle: Singles.nakedSingle(in: board)
        case .pointing: LockedCandidates.pointing(in: board)
        case .claiming: LockedCandidates.claiming(in: board)
        case .nakedPair: Subsets.naked(size: 2, in: board)
        case .hiddenPair: Subsets.hidden(size: 2, in: board)
        case .nakedTriple: Subsets.naked(size: 3, in: board)
        case .hiddenTriple: Subsets.hidden(size: 3, in: board)
        case .nakedQuad: Subsets.naked(size: 4, in: board)
        case .hiddenQuad: Subsets.hidden(size: 4, in: board)
        case .xWing: Fish.find(size: 2, in: board)
        case .swordfish: Fish.find(size: 3, in: board)
        case .jellyfish: Fish.find(size: 4, in: board)
        case .skyscraper: SingleDigitPatterns.skyscraper(in: board)
        case .twoStringKite: SingleDigitPatterns.twoStringKite(in: board)
        case .simpleColoring: SingleDigitPatterns.simpleColoring(in: board)
        case .xyWing: Wings.xyWing(in: board)
        case .xyzWing: Wings.xyzWing(in: board)
        case .wWing: Wings.wWing(in: board)
        case .uniqueRectangle: Uniqueness.uniqueRectangle(in: board)
        case .bugPlusOne: Uniqueness.bugPlusOne(in: board)
        case .xyChain: Chains.xyChain(in: board)
        }
    }
}
