import Foundation
import FactoryCore

/// A destination for events: console, TelemetryDeck, PostHog, Firebase and so on.
public protocol AnalyticsProvider {
    func track(event: String, properties: [String: String])
}

/// Fans every event out to all registered providers. Apps call `Analytics.shared.track(...)`
/// and never talk to a vendor SDK directly, so a vendor can be swapped in one place.
public final class Analytics {
    public static let shared = Analytics()

    private let lock = NSLock()
    private var providers: [AnalyticsProvider] = []

    public init() {}

    public func add(_ provider: AnalyticsProvider) {
        lock.lock()
        providers.append(provider)
        lock.unlock()
    }

    public func track(_ event: String, properties: [String: String] = [:]) {
        lock.lock()
        let current = providers
        lock.unlock()
        for provider in current {
            provider.track(event: event, properties: properties)
        }
    }
}

/// Prints events to the unified log. Useful in debug builds and TestFlight.
public struct ConsoleAnalyticsProvider: AnalyticsProvider {
    private let log = Log(category: "analytics")

    public init() {}

    public func track(event: String, properties: [String: String]) {
        if properties.isEmpty {
            log.info(event)
        } else {
            let details = properties
                .sorted { $0.key < $1.key }
                .map { "\($0.key)=\($0.value)" }
                .joined(separator: " ")
            log.info("\(event) \(details)")
        }
    }
}
