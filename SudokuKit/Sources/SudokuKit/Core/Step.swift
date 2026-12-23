/// One logical move, with everything needed to show and explain it.
public struct Step: Hashable, Sendable {
    public var technique: Technique
    /// Digits this step proves. Empty for steps that only remove candidates.
    public var placements: [CellDigit]
    /// Candidates this step rules out. Only lists candidates that are actually present.
    public var eliminations: [CellDigit]
    /// Candidates that make up the pattern, to show in the main tip color.
    public var keyCandidates: [CellDigit]
    /// A second group to tell apart from the first: the other color, the wings, the links.
    public var otherCandidates: [CellDigit]
    /// Rows, columns and boxes to shade.
    public var houses: [House]
    /// Points at the area without giving the move away, e.g. "Look at where 7 can go in the center box."
    public var nudge: String
    /// Why the step works, in plain words.
    public var explanation: String

    public init(
        technique: Technique,
        placements: [CellDigit] = [],
        eliminations: [CellDigit] = [],
        keyCandidates: [CellDigit] = [],
        otherCandidates: [CellDigit] = [],
        houses: [House] = [],
        nudge: String,
        explanation: String
    ) {
        self.technique = technique
        self.placements = placements
        self.eliminations = eliminations
        self.keyCandidates = keyCandidates
        self.otherCandidates = otherCandidates
        self.houses = houses
        self.nudge = nudge
        self.explanation = explanation
    }

    /// Cells that form the pattern (not the cells that only lose candidates).
    public var patternCells: Set<Cell> {
        Set((placements + keyCandidates + otherCandidates).map(\.cell))
    }
}
