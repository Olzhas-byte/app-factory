import Foundation
import os

/// Thin wrapper over `os.Logger` so every module logs under the app's bundle id.
public struct Log {
    private let logger: Logger

    public init(category: String) {
        logger = Logger(
            subsystem: Bundle.main.bundleIdentifier ?? "factory",
            category: category
        )
    }

    public func info(_ message: String) {
        logger.info("\(message, privacy: .public)")
    }

    public func error(_ message: String) {
        logger.error("\(message, privacy: .public)")
    }
}
