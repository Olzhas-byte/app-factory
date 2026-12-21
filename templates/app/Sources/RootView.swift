import SwiftUI
import FactoryCore
import FactoryDesign

struct RootView: View {
    @Environment(\.theme) private var theme

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: theme.spacing) {
                    Text(AppContent.config.displayName)
                        .font(theme.titleFont)

                    Text("The first screen goes here.")
                        .font(theme.font(.body))
                        .foregroundStyle(theme.textSecondary)
                        .factoryCard()

                    Text("Version \(AppConfig.versionString)")
                        .font(theme.font(.footnote))
                        .foregroundStyle(theme.textSecondary)
                }
                .padding(24)
            }
            .factoryScreen()
        }
    }
}
