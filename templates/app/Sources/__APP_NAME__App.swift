import SwiftUI
import FactoryAnalytics
import FactoryDesign
import FactoryOnboarding

@main
struct __APP_NAME__App: App {
    @AppStorage("didFinishOnboarding") private var didFinishOnboarding = false

    init() {
        Analytics.shared.add(ConsoleAnalyticsProvider())
    }

    var body: some Scene {
        WindowGroup {
            Group {
                if didFinishOnboarding {
                    RootView()
                } else {
                    OnboardingView(pages: AppContent.onboarding) {
                        Analytics.shared.track("onboarding_finished")
                        didFinishOnboarding = true
                    }
                }
            }
            .theme(AppContent.theme)
        }
    }
}
