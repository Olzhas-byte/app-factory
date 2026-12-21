import StoreKit
import SwiftUI
import FactoryCore
import FactoryDesign

/// Themed paywall: headline, benefit list, one button per product, restore and legal links.
public struct PaywallView: View {
    @Environment(\.theme) private var theme
    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var store: PurchaseStore

    private let title: String
    private let benefits: [String]
    private let config: AppConfig

    public init(store: PurchaseStore, title: String, benefits: [String], config: AppConfig) {
        self.store = store
        self.title = title
        self.benefits = benefits
        self.config = config
    }

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: theme.spacing) {
                Text(title)
                    .font(theme.titleFont)

                VStack(alignment: .leading, spacing: 12) {
                    ForEach(benefits, id: \.self) { benefit in
                        Label(benefit, systemImage: "checkmark.circle.fill")
                            .font(theme.font(.body))
                    }
                }
                .factoryCard()

                if store.isLoading && store.products.isEmpty {
                    ProgressView()
                        .frame(maxWidth: .infinity)
                }

                ForEach(store.products, id: \.id) { product in
                    Button {
                        Task {
                            if await store.purchase(product) {
                                dismiss()
                            }
                        }
                    } label: {
                        VStack(spacing: 2) {
                            Text(product.displayName)
                            Text(product.displayPrice)
                                .font(theme.font(.subheadline))
                        }
                    }
                    .buttonStyle(.factoryPrimary)
                }

                if let error = store.lastError {
                    Text(error)
                        .font(theme.font(.footnote))
                        .foregroundStyle(.red)
                }

                Button("Restore purchases") {
                    Task { await store.restore() }
                }
                .font(theme.font(.footnote))
                .frame(maxWidth: .infinity)

                HStack(spacing: 16) {
                    if let url = config.termsURL {
                        Link("Terms of Use", destination: url)
                    }
                    if let url = config.privacyPolicyURL {
                        Link("Privacy Policy", destination: url)
                    }
                }
                .font(theme.font(.footnote))
                .frame(maxWidth: .infinity)
            }
            .padding(24)
        }
        .factoryScreen()
        .task {
            if store.products.isEmpty {
                await store.load()
            }
        }
    }
}
