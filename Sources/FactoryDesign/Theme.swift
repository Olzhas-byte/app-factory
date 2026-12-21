import SwiftUI
import UIKit

/// Design tokens for one visual style. Apps pick a preset (or build their own)
/// and inject it with `.theme(...)`; every Factory component reads it from the environment.
public struct Theme {
    public var name: String
    public var accent: Color
    public var onAccent: Color
    public var background: Color
    public var surface: Color
    public var textPrimary: Color
    public var textSecondary: Color
    public var cornerRadius: CGFloat
    public var spacing: CGFloat
    public var fontDesign: Font.Design
    public var titleWeight: Font.Weight

    public init(
        name: String,
        accent: Color,
        onAccent: Color,
        background: Color,
        surface: Color,
        textPrimary: Color,
        textSecondary: Color,
        cornerRadius: CGFloat,
        spacing: CGFloat,
        fontDesign: Font.Design,
        titleWeight: Font.Weight
    ) {
        self.name = name
        self.accent = accent
        self.onAccent = onAccent
        self.background = background
        self.surface = surface
        self.textPrimary = textPrimary
        self.textSecondary = textSecondary
        self.cornerRadius = cornerRadius
        self.spacing = spacing
        self.fontDesign = fontDesign
        self.titleWeight = titleWeight
    }

    /// A system text style rendered in the theme's font design.
    public func font(_ style: Font.TextStyle, weight: Font.Weight? = nil) -> Font {
        Font.system(style, design: fontDesign, weight: weight)
    }

    /// Large screen title in the theme's weight.
    public var titleFont: Font {
        font(.largeTitle, weight: titleWeight)
    }
}

public extension Color {
    /// A colour that switches between light and dark appearance.
    init(light: Color, dark: Color) {
        self.init(uiColor: UIColor { traits in
            traits.userInterfaceStyle == .dark ? UIColor(dark) : UIColor(light)
        })
    }

    /// A colour from a 24-bit hex value such as `0x1C1C1E`.
    init(hex: UInt32) {
        self.init(
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255
        )
    }
}

private struct ThemeKey: EnvironmentKey {
    static let defaultValue = Theme.minimal
}

public extension EnvironmentValues {
    var theme: Theme {
        get { self[ThemeKey.self] }
        set { self[ThemeKey.self] = newValue }
    }
}

public extension View {
    /// Injects a theme for this view tree and tints system controls with its accent.
    func theme(_ theme: Theme) -> some View {
        environment(\.theme, theme).tint(theme.accent)
    }
}
