public enum Difficulty: String, CaseIterable, Codable, Comparable, Hashable, Sendable, Identifiable, CodingKeyRepresentable {
    case easy, medium, hard, expert, master

    public var id: String { rawValue }
    public var name: String { rawValue.capitalized }
    public static func < (a: Difficulty, b: Difficulty) -> Bool {
        allCases.firstIndex(of: a)! < allCases.firstIndex(of: b)!
    }

    /// What a puzzle of this difficulty asks of the player.
    public var summary: String {
        switch self {
        case .easy: "Find the only spot for a digit"
        case .medium: "Singles and locked digits"
        case .hard: "Needs notes: pairs and triples"
        case .expert: "X-Wings, XY-Wings and other patterns"
        case .master: "Coloring and chains"
        }
    }
}

/// The solving methods the app knows, easiest first. The solver always tries them in this order,
/// so a puzzle's difficulty is the difficulty of the hardest one it could not avoid.
public enum Technique: String, CaseIterable, Codable, Hashable, Sendable, Identifiable {
    case fullHouse, hiddenSingle
    case nakedSingle, pointing, claiming
    case nakedPair, hiddenPair, nakedTriple, hiddenTriple, nakedQuad, hiddenQuad
    case xWing, skyscraper, twoStringKite, xyWing, uniqueRectangle, xyzWing, swordfish
    case wWing, simpleColoring, bugPlusOne, jellyfish, xyChain

    public var id: String { rawValue }

    public var difficulty: Difficulty {
        switch self {
        case .fullHouse, .hiddenSingle: .easy
        case .nakedSingle, .pointing, .claiming: .medium
        case .nakedPair, .hiddenPair, .nakedTriple, .hiddenTriple, .nakedQuad, .hiddenQuad: .hard
        case .xWing, .skyscraper, .twoStringKite, .xyWing, .uniqueRectangle, .xyzWing, .swordfish: .expert
        case .wWing, .simpleColoring, .bugPlusOne, .jellyfish, .xyChain: .master
        }
    }

    public var name: String {
        switch self {
        case .fullHouse: "Last Cell"
        case .hiddenSingle: "Hidden Single"
        case .nakedSingle: "Naked Single"
        case .pointing: "Pointing Digits"
        case .claiming: "Claiming Digits"
        case .nakedPair: "Naked Pair"
        case .hiddenPair: "Hidden Pair"
        case .nakedTriple: "Naked Triple"
        case .hiddenTriple: "Hidden Triple"
        case .nakedQuad: "Naked Quad"
        case .hiddenQuad: "Hidden Quad"
        case .xWing: "X-Wing"
        case .skyscraper: "Skyscraper"
        case .twoStringKite: "Two-String Kite"
        case .xyWing: "XY-Wing"
        case .uniqueRectangle: "Unique Rectangle"
        case .xyzWing: "XYZ-Wing"
        case .swordfish: "Swordfish"
        case .wWing: "W-Wing"
        case .simpleColoring: "Simple Coloring"
        case .bugPlusOne: "BUG+1"
        case .jellyfish: "Jellyfish"
        case .xyChain: "XY-Chain"
        }
    }
}
