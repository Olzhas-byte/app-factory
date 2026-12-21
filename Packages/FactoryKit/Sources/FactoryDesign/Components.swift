import SwiftUI

/// Full-width filled button in the theme's accent colour.
public struct FactoryPrimaryButtonStyle: ButtonStyle {
    @Environment(\.theme) private var theme
    @Environment(\.isEnabled) private var isEnabled

    public init() {}

    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(theme.font(.headline))
            .foregroundStyle(theme.onAccent)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(theme.accent, in: RoundedRectangle(cornerRadius: theme.cornerRadius))
            .opacity(isEnabled ? (configuration.isPressed ? 0.8 : 1) : 0.4)
    }
}

/// Full-width outlined button for the secondary action on a screen.
public struct FactorySecondaryButtonStyle: ButtonStyle {
    @Environment(\.theme) private var theme

    public init() {}

    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(theme.font(.headline))
            .foregroundStyle(theme.textPrimary)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(theme.surface, in: RoundedRectangle(cornerRadius: theme.cornerRadius))
            .opacity(configuration.isPressed ? 0.7 : 1)
    }
}

public extension ButtonStyle where Self == FactoryPrimaryButtonStyle {
    static var factoryPrimary: FactoryPrimaryButtonStyle { FactoryPrimaryButtonStyle() }
}

public extension ButtonStyle where Self == FactorySecondaryButtonStyle {
    static var factorySecondary: FactorySecondaryButtonStyle { FactorySecondaryButtonStyle() }
}

private struct CardModifier: ViewModifier {
    @Environment(\.theme) private var theme

    func body(content: Content) -> some View {
        content
            .padding(theme.spacing)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(theme.surface, in: RoundedRectangle(cornerRadius: theme.cornerRadius))
    }
}

private struct ScreenModifier: ViewModifier {
    @Environment(\.theme) private var theme

    func body(content: Content) -> some View {
        content
            .foregroundStyle(theme.textPrimary)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(theme.background.ignoresSafeArea())
    }
}

public extension View {
    /// Wraps the view in a padded surface-coloured card.
    func factoryCard() -> some View {
        modifier(CardModifier())
    }

    /// Fills the screen with the theme background and sets the default text colour.
    func factoryScreen() -> some View {
        modifier(ScreenModifier())
    }
}
