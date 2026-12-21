import SwiftUI

/// Built-in styles. The ids here match `registry/designs.yaml`.
public extension Theme {
    /// Quiet, black-and-white, lots of air. Finance, notes, trackers.
    static let minimal = Theme(
        name: "minimal",
        accent: Color(light: Color(hex: 0x111111), dark: Color(hex: 0xF2F2F2)),
        onAccent: Color(light: .white, dark: Color(hex: 0x111111)),
        background: Color(light: .white, dark: Color(hex: 0x0B0B0C)),
        surface: Color(light: Color(hex: 0xF4F4F5), dark: Color(hex: 0x1A1A1C)),
        textPrimary: Color(light: Color(hex: 0x111111), dark: Color(hex: 0xF2F2F2)),
        textSecondary: Color(light: Color(hex: 0x6B6B70), dark: Color(hex: 0x9A9AA0)),
        cornerRadius: 12,
        spacing: 16,
        fontDesign: .default,
        titleWeight: .semibold
    )

    /// Rounded, bright, friendly. Habits, kids, casual utilities.
    static let playful = Theme(
        name: "playful",
        accent: Color(hex: 0xFF5A5F),
        onAccent: .white,
        background: Color(light: Color(hex: 0xFFF8F0), dark: Color(hex: 0x17131F)),
        surface: Color(light: .white, dark: Color(hex: 0x241E30)),
        textPrimary: Color(light: Color(hex: 0x2B2140), dark: Color(hex: 0xF6F0FF)),
        textSecondary: Color(light: Color(hex: 0x7A6F8F), dark: Color(hex: 0xA79DBB)),
        cornerRadius: 22,
        spacing: 18,
        fontDesign: .rounded,
        titleWeight: .heavy
    )

    /// Dark, gold accent, serif titles. Paid tools, journals, wellness.
    static let premium = Theme(
        name: "premium",
        accent: Color(hex: 0xD4AF6A),
        onAccent: Color(hex: 0x14110B),
        background: Color(light: Color(hex: 0xFAF7F2), dark: Color(hex: 0x0E0D0B)),
        surface: Color(light: .white, dark: Color(hex: 0x1B1915)),
        textPrimary: Color(light: Color(hex: 0x1C1A16), dark: Color(hex: 0xF5F0E6)),
        textSecondary: Color(light: Color(hex: 0x77705F), dark: Color(hex: 0xA39B88)),
        cornerRadius: 16,
        spacing: 20,
        fontDesign: .serif,
        titleWeight: .bold
    )

    /// Dense, system-blue, no decoration. Calculators, converters, pro tools.
    static let utility = Theme(
        name: "utility",
        accent: Color(hex: 0x0A84FF),
        onAccent: .white,
        background: Color(light: Color(hex: 0xF2F2F7), dark: .black),
        surface: Color(light: .white, dark: Color(hex: 0x1C1C1E)),
        textPrimary: Color(light: .black, dark: .white),
        textSecondary: Color(light: Color(hex: 0x6C6C70), dark: Color(hex: 0x8E8E93)),
        cornerRadius: 10,
        spacing: 12,
        fontDesign: .default,
        titleWeight: .bold
    )

    /// Looks a preset up by its registry id; unknown ids fall back to `minimal`.
    static func preset(_ id: String) -> Theme {
        switch id {
        case "playful": return .playful
        case "premium": return .premium
        case "utility": return .utility
        default: return .minimal
        }
    }
}
