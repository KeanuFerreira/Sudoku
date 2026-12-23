/// One of the 81 squares, numbered left to right, top to bottom.
public struct Cell: Hashable, Comparable, Sendable, Codable {
    public let index: Int

    @inlinable public init(_ index: Int) {
        precondition((0..<81).contains(index), "Cell index out of range")
        self.index = index
    }
    /// `row` and `column` are 0...8.
    @inlinable public init(row: Int, column: Int) { self.init(row * 9 + column) }

    @inlinable public var row: Int { index / 9 }
    @inlinable public var column: Int { index % 9 }
    @inlinable public var box: Int { row / 3 * 3 + column / 3 }

    @inlinable public static func < (a: Cell, b: Cell) -> Bool { a.index < b.index }

    public static let all: [Cell] = (0..<81).map(Cell.init)

    /// The 20 other cells that share a row, column or box with this one.
    public var peers: [Cell] { Self.peerTable[index] }
    @inlinable public func sees(_ other: Cell) -> Bool {
        self != other && (row == other.row || column == other.column || box == other.box)
    }

    /// The three houses this cell belongs to: row, column, box.
    public var houses: [House] { [.row(row), .column(column), .box(box)] }

    /// Name for people, e.g. "row 4, column 7".
    public var spokenName: String { "row \(row + 1), column \(column + 1)" }
    /// Compact name, e.g. "R4C7".
    public var shortName: String { "R\(row + 1)C\(column + 1)" }

    private static let peerTable: [[Cell]] = all.map { cell in all.filter { cell.sees($0) } }

    public init(from decoder: any Decoder) throws {
        let container = try decoder.singleValueContainer()
        let index = try container.decode(Int.self)
        guard (0..<81).contains(index) else {
            throw DecodingError.dataCorruptedError(in: container, debugDescription: "Cell must be 0...80")
        }
        self.index = index
    }
    public func encode(to encoder: any Encoder) throws {
        var container = encoder.singleValueContainer()
        try container.encode(index)
    }
}

/// A row, column or box. Each holds every digit exactly once. Indices are 0...8.
public enum House: Hashable, Sendable {
    case row(Int), column(Int), box(Int)

    public static let rows: [House] = (0..<9).map(House.row)
    public static let columns: [House] = (0..<9).map(House.column)
    public static let boxes: [House] = (0..<9).map(House.box)
    public static let all: [House] = boxes + rows + columns

    public var cells: [Cell] {
        switch self {
        case .row(let i): Self.rowCells[i]
        case .column(let i): Self.columnCells[i]
        case .box(let i): Self.boxCells[i]
        }
    }

    public func contains(_ cell: Cell) -> Bool {
        switch self {
        case .row(let i): cell.row == i
        case .column(let i): cell.column == i
        case .box(let i): cell.box == i
        }
    }

    /// Name for people, e.g. "row 4" or "the top-left box".
    public var name: String {
        switch self {
        case .row(let i): "row \(i + 1)"
        case .column(let i): "column \(i + 1)"
        case .box(let i): "the \(Self.boxNames[i]) box"
        }
    }

    private static let boxNames = [
        "top-left", "top-middle", "top-right",
        "middle-left", "center", "middle-right",
        "bottom-left", "bottom-middle", "bottom-right",
    ]
    private static let rowCells = (0..<9).map { r in (0..<9).map { Cell(row: r, column: $0) } }
    private static let columnCells = (0..<9).map { c in (0..<9).map { Cell(row: $0, column: c) } }
    private static let boxCells = (0..<9).map { b in Cell.all.filter { $0.box == b } }
}

/// A digit in a particular cell: a placement, a note or a candidate.
public struct CellDigit: Hashable, Comparable, Codable, Sendable {
    public var cell: Cell
    public var digit: Int
    public init(_ cell: Cell, _ digit: Int) {
        self.cell = cell
        self.digit = digit
    }
    public static func < (a: CellDigit, b: CellDigit) -> Bool {
        (a.cell, a.digit) < (b.cell, b.digit)
    }
}
