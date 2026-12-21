import Combine
import Foundation
import StoreKit
import FactoryCore

/// StoreKit 2 wrapper: loads products, buys, restores and tracks what the user owns.
/// No server and no third-party SDK; entitlements come from the device's verified transactions.
@MainActor
public final class PurchaseStore: ObservableObject {
    @Published public private(set) var products: [Product] = []
    @Published public private(set) var purchasedProductIDs: Set<String> = []
    @Published public private(set) var isLoading = false
    @Published public var lastError: String?

    private let productIDs: [String]
    private let log = Log(category: "purchases")
    private var updatesTask: Task<Void, Never>?

    public init(productIDs: [String]) {
        self.productIDs = productIDs
        updatesTask = Task { [weak self] in
            for await update in StoreKit.Transaction.updates {
                if case .verified(let transaction) = update {
                    await transaction.finish()
                }
                await self?.refreshEntitlements()
            }
        }
    }

    deinit {
        updatesTask?.cancel()
    }

    /// True when the user owns any of this app's products (subscription or lifetime).
    public var isPro: Bool {
        !purchasedProductIDs.isEmpty
    }

    /// Fetches products from the App Store and refreshes ownership. Call once at launch.
    public func load() async {
        isLoading = true
        defer { isLoading = false }
        do {
            let loaded = try await Product.products(for: productIDs)
            products = loaded.sorted { $0.price < $1.price }
        } catch {
            log.error("load failed: \(error.localizedDescription)")
            lastError = error.localizedDescription
        }
        await refreshEntitlements()
    }

    /// Starts a purchase. Returns true only when the purchase completed and was verified.
    @discardableResult
    public func purchase(_ product: Product) async -> Bool {
        do {
            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                guard case .verified(let transaction) = verification else {
                    lastError = "Purchase could not be verified."
                    return false
                }
                await transaction.finish()
                await refreshEntitlements()
                return true
            case .userCancelled, .pending:
                return false
            @unknown default:
                return false
            }
        } catch {
            log.error("purchase failed: \(error.localizedDescription)")
            lastError = error.localizedDescription
            return false
        }
    }

    /// Asks the App Store to resync transactions, then refreshes ownership.
    public func restore() async {
        do {
            try await AppStore.sync()
        } catch {
            lastError = error.localizedDescription
        }
        await refreshEntitlements()
    }

    public func refreshEntitlements() async {
        var owned = Set<String>()
        for await entitlement in StoreKit.Transaction.currentEntitlements {
            if case .verified(let transaction) = entitlement, transaction.revocationDate == nil {
                owned.insert(transaction.productID)
            }
        }
        purchasedProductIDs = owned
    }
}
