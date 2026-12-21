import Foundation

/// Static facts about an app that several modules need (paywall footer, settings screen, support).
public struct AppConfig: Equatable {
    public var displayName: String
    public var privacyPolicyURL: URL?
    public var termsURL: URL?
    public var supportEmail: String?

    public init(
        displayName: String,
        privacyPolicyURL: URL? = nil,
        termsURL: URL? = nil,
        supportEmail: String? = nil
    ) {
        self.displayName = displayName
        self.privacyPolicyURL = privacyPolicyURL
        self.termsURL = termsURL
        self.supportEmail = supportEmail
    }

    /// `mailto:` link for the support address, if one is set.
    public var supportURL: URL? {
        guard let supportEmail, !supportEmail.isEmpty else { return nil }
        return URL(string: "mailto:\(supportEmail)")
    }

    /// Marketing version and build number from the main bundle, e.g. "1.0.0 (3)".
    public static var versionString: String {
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "0"
        let build = info?["CFBundleVersion"] as? String ?? "0"
        return "\(version) (\(build))"
    }
}
