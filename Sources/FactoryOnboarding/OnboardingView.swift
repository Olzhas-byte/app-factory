import SwiftUI
import FactoryDesign

/// One onboarding slide: an SF Symbol, a title and a short explanation.
public struct OnboardingPage: Identifiable {
    public let id = UUID()
    public var systemImage: String
    public var title: String
    public var text: String

    public init(systemImage: String, title: String, text: String) {
        self.systemImage = systemImage
        self.title = title
        self.text = text
    }
}

/// Paged onboarding with a single button that advances and, on the last page, finishes.
public struct OnboardingView: View {
    @Environment(\.theme) private var theme
    @State private var selection = 0

    private let pages: [OnboardingPage]
    private let nextTitle: String
    private let finishTitle: String
    private let onFinish: () -> Void

    public init(
        pages: [OnboardingPage],
        nextTitle: String = "Continue",
        finishTitle: String = "Get started",
        onFinish: @escaping () -> Void
    ) {
        self.pages = pages
        self.nextTitle = nextTitle
        self.finishTitle = finishTitle
        self.onFinish = onFinish
    }

    private var isLastPage: Bool {
        selection >= pages.count - 1
    }

    public var body: some View {
        VStack(spacing: theme.spacing) {
            TabView(selection: $selection) {
                ForEach(Array(pages.enumerated()), id: \.element.id) { index, page in
                    VStack(spacing: theme.spacing) {
                        Image(systemName: page.systemImage)
                            .font(.system(size: 72))
                            .foregroundStyle(theme.accent)
                            .padding(.bottom, theme.spacing)
                        Text(page.title)
                            .font(theme.font(.title, weight: theme.titleWeight))
                            .multilineTextAlignment(.center)
                        Text(page.text)
                            .font(theme.font(.body))
                            .foregroundStyle(theme.textSecondary)
                            .multilineTextAlignment(.center)
                    }
                    .padding(.horizontal, 32)
                    .tag(index)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .always))

            Button(isLastPage ? finishTitle : nextTitle) {
                if isLastPage {
                    onFinish()
                } else {
                    withAnimation { selection += 1 }
                }
            }
            .buttonStyle(.factoryPrimary)
            .padding(.horizontal, 24)
            .padding(.bottom, 24)
        }
        .factoryScreen()
    }
}
