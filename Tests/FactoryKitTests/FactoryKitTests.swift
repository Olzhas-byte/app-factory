import XCTest
import FactoryAnalytics
import FactoryCore

final class FactoryKitTests: XCTestCase {
    private final class Recorder: AnalyticsProvider {
        var events: [(String, [String: String])] = []

        func track(event: String, properties: [String: String]) {
            events.append((event, properties))
        }
    }

    func testAnalyticsFansOutToEveryProvider() {
        let analytics = Analytics()
        let first = Recorder()
        let second = Recorder()
        analytics.add(first)
        analytics.add(second)

        analytics.track("paywall_shown", properties: ["source": "settings"])

        XCTAssertEqual(first.events.count, 1)
        XCTAssertEqual(second.events.count, 1)
        XCTAssertEqual(first.events.first?.0, "paywall_shown")
        XCTAssertEqual(first.events.first?.1, ["source": "settings"])
    }

    func testAnalyticsWithoutProvidersDoesNothing() {
        Analytics().track("ignored")
    }

    func testSupportURLIsMailtoLink() {
        let config = AppConfig(displayName: "Demo", supportEmail: "help@example.com")
        XCTAssertEqual(config.supportURL?.absoluteString, "mailto:help@example.com")
    }

    func testSupportURLIsNilWithoutEmail() {
        XCTAssertNil(AppConfig(displayName: "Demo").supportURL)
        XCTAssertNil(AppConfig(displayName: "Demo", supportEmail: "").supportURL)
    }
}
