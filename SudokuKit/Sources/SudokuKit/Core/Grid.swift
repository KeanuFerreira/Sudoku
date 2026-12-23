/// The digits written on the board. Empty cells are nil.
public struct Grid: Hashable, Sendable {
    /// 81 values, 0 for empty.
    private(set) var storage: [UInt8]

    public init() { storage = Array(repeating: 0, count: 81) }

    /// Reads 81 characters, where 1-9 are digits and `.` or `0` is empty. Whitespace is ignored.
    public init?(_ text: String) {
        var values: [UInt8] = []
        for character in text where !character.isWhitespace {
            if character == "." { values.append(0); continue }
            guard let ascii = character.asciiValue, (48...57).contains(ascii) else { return nil }
            values.append(ascii - 48)
        }
        guard values.count == 81 else { return nil }
        storage = values
    }

    public subscript(cell: Cell) -> Int? {
        get { storage[cell.index] == 0 ? nil : Int(storage[cell.index]) }
        set {
            precondition(newValue.map((1...9).contains) ?? true, "Digits must be 1...9")
            storage[cell.index] = UInt8(newValue ?? 0)
        }
    }

    public var filledCount: Int { storage.count { $0 != 0 } }
    public var isFull: Bool { !storage.contains(0) }
    public var emptyCells: [Cell] { Cell.all.filter { storage[$0.index] == 0 } }
    public func count(of digit: Int) -> Int { storage.count { $0 == UInt8(digit) } }

    /// Digits already used in the row, column and box of a cell, not counting the cell itself.
    public func digitsSeen(by cell: Cell) -> DigitSet {
        var seen = DigitSet()
        for peer in cell.peers where storage[peer.index] != 0 { seen.insert(Int(storage[peer.index])) }
        return seen
    }

    /// Every cell whose digit is repeated in its row, column or box.
    public var conflicts: Set<Cell> {
        Set(Cell.all.filter { cell in
            guard let digit = self[cell] else { return false }
            return digitsSeen(by: cell).contains(digit)
        })
    }

    /// True when the board is full and follows the rules.
    public var isSolved: Bool { isFull && conflicts.isEmpty }
}

extension Grid: CustomStringConvertible, Codable {
    /// 81 characters with `.` for empty; round-trips through `init(_:)`.
    public var description: String { storage.map { $0 == 0 ? "." : String($0) }.joined() }

    public init(from decoder: any Decoder) throws {
        let container = try decoder.singleValueContainer()
        guard let grid = Grid(try container.decode(String.self)) else {
            throw DecodingError.dataCorruptedError(in: container, debugDescription: "Expected 81 digits")
        }
        self = grid
    }
    public func encode(to encoder: any Encoder) throws {
        var container = encoder.singleValueContainer()
        try container.encode(description)
    }
}
