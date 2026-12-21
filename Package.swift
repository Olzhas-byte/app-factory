// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "FactoryKit",
    platforms: [.iOS(.v17)],
    products: [
        .library(name: "FactoryCore", targets: ["FactoryCore"]),
        .library(name: "FactoryAnalytics", targets: ["FactoryAnalytics"]),
        .library(name: "FactoryDesign", targets: ["FactoryDesign"]),
        .library(name: "FactoryOnboarding", targets: ["FactoryOnboarding"]),
        .library(name: "FactoryPurchases", targets: ["FactoryPurchases"]),
    ],
    targets: [
        .target(name: "FactoryCore"),
        .target(name: "FactoryAnalytics", dependencies: ["FactoryCore"]),
        .target(name: "FactoryDesign"),
        .target(name: "FactoryOnboarding", dependencies: ["FactoryDesign"]),
        .target(name: "FactoryPurchases", dependencies: ["FactoryCore", "FactoryDesign"]),
        .testTarget(
            name: "FactoryKitTests",
            dependencies: ["FactoryCore", "FactoryAnalytics"]
        ),
    ]
)
