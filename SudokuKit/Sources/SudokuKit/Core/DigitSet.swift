/// A small set of the digits 1...9, stored as a bit mask.
public struct DigitSet: Hashable, Sendable {
    /// Bit `d - 1` is set when digit `d` is in the set.
    public var bits: UInt16

    @inlinable public init(bits: UInt16 = 0) { self.bits = bits }
    @inlinable public init(_ digit: Int) { bits = 1 << UInt16(digit - 1) }
    public init(_ digits: some Sequence<Int>) {
        bits = digits.reduce(0) { $0 | 1 << UInt16($1 - 1) }
    }

    public static let all = DigitSet(bits: 0x1FF)

    @inlinable public var count: Int { bits.nonzeroBitCount }
    @inlinable public var isEmpty: Bool { bits == 0 }
    /// The smallest digit in the set.
    @inlinable public var first: Int? { bits == 0 ? nil : bits.trailingZeroBitCount + 1 }
    /// The digit, when the set holds exactly one.
    @inlinable public var only: Int? { bits != 0 && bits & (bits - 1) == 0 ? first : nil }

    @inlinable public func contains(_ digit: Int) -> Bool { bits & (1 << UInt16(digit - 1)) != 0 }
    @inlinable public mutating func insert(_ digit: Int) { bits |= 1 << UInt16(digit - 1) }
    @inlinable public mutating func remove(_ digit: Int) { bits &= ~(1 << UInt16(digit - 1)) }

    @inlinable public func union(_ other: DigitSet) -> DigitSet { DigitSet(bits: bits | other.bits) }
    @inlinable public func intersection(_ other: DigitSet) -> DigitSet { DigitSet(bits: bits & other.bits) }
    @inlinable public func subtracting(_ other: DigitSet) -> DigitSet { DigitSet(bits: bits & ~other.bits) }
    @inlinable public func isSubset(of other: DigitSet) -> Bool { bits & ~other.bits == 0 }
}

extension DigitSet: Sequence {
    public struct Iterator: IteratorProtocol {
        @usableFromInline var bits: UInt16
        @inlinable init(bits: UInt16) { self.bits = bits }
        @inlinable public mutating func next() -> Int? {
            guard bits != 0 else { return nil }
            defer { bits &= bits - 1 }
            return bits.trailingZeroBitCount + 1
        }
    }
    @inlinable public func makeIterator() -> Iterator { Iterator(bits: bits) }
    @inlinable public var underestimatedCount: Int { count }
}

extension DigitSet: ExpressibleByArrayLiteral, CustomStringConvertible, Codable {
    public init(arrayLiteral elements: Int...) { self.init(elements) }
    public var description: String { "{" + map(String.init).joined(separator: ",") + "}" }

    public init(from decoder: any Decoder) throws {
        let container = try decoder.singleValueContainer()
        let bits = try container.decode(UInt16.self)
        guard bits <= 0x1FF else {
            throw DecodingError.dataCorruptedError(in: container, debugDescription: "Digits must be 1...9")
        }
        self.bits = bits
    }
    public func encode(to encoder: any Encoder) throws {
        var container = encoder.singleValueContainer()
        try container.encode(bits)
    }
}
