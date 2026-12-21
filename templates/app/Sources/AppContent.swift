import Foundation
import FactoryCore
import FactoryDesign
import FactoryOnboarding

/// Everything that makes this app itself: style, texts, links. Edit here first.
enum AppContent {
    static let theme = Theme.minimal

    static let config = AppConfig(
        displayName: "__DISPLAY_NAME__",
        privacyPolicyURL: nil,
        termsURL: nil,
        supportEmail: nil
    )

    static let onboarding: [OnboardingPage] = [
        OnboardingPage(
            systemImage: "sparkles",
            title: "__DISPLAY_NAME__",
            text: "One sentence about what this app does for you."
        ),
        OnboardingPage(
            systemImage: "checkmark.circle",
            title: "Ready",
            text: "One sentence about the first thing to do."
        ),
    ]
}
