import Capacitor
import StoreKit

/// Buys coin packs with the App Store. The game server checks every receipt and adds the coins,
/// and only then is a purchase marked as finished. Until that happens the App Store keeps offering it again.
@objc(StorePlugin)
public class StorePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StorePlugin"
    public let jsName = "Store"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "products", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "buy", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pending", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise)
    ]

    private var updates: Task<Void, Never>?

    override public func load() {
        updates = Task { [weak self] in
            for await result in Transaction.updates {
                guard case .verified(let deal) = result, deal.revocationDate == nil else { continue }
                self?.notifyListeners("bought", data: ["receipt": result.jwsRepresentation], retainUntilConsumed: true)
            }
        }
    }

    deinit {
        updates?.cancel()
    }

    @objc func products(_ call: CAPPluginCall) {
        let ids = call.getArray("ids", String.self) ?? []
        Task {
            do {
                let list = try await Product.products(for: ids)
                call.resolve(["list": list.map { ["id": $0.id, "name": $0.displayName, "price": $0.displayPrice] }])
            } catch {
                call.reject("The App Store did not answer. Try again in a moment.", "failed")
            }
        }
    }

    @objc func buy(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let text = call.getString("account"), let account = UUID(uuidString: text) else {
            call.reject("Something is missing", "failed")
            return
        }
        Task { @MainActor in
            do {
                guard let product = try await Product.products(for: [id]).first else {
                    call.reject("The App Store does not have this pack.", "failed")
                    return
                }
                switch try await product.purchase(options: [.appAccountToken(account)]) {
                case .success(let result):
                    guard case .verified = result else {
                        call.reject("The App Store receipt could not be checked.", "failed")
                        return
                    }
                    call.resolve(["state": "bought", "receipt": result.jwsRepresentation])
                case .userCancelled:
                    call.resolve(["state": "cancelled"])
                case .pending:
                    call.resolve(["state": "pending"])
                @unknown default:
                    call.resolve(["state": "pending"])
                }
            } catch {
                call.reject("The purchase did not go through. Try again in a moment.", "failed")
            }
        }
    }

    /// Purchases that were paid but whose coins never arrived, for example because the internet dropped.
    @objc func pending(_ call: CAPPluginCall) {
        Task {
            var list: [String] = []
            for await result in Transaction.unfinished {
                if case .verified(let deal) = result, deal.revocationDate == nil { list.append(result.jwsRepresentation) }
            }
            call.resolve(["list": list])
        }
    }

    @objc func finish(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        Task {
            for await result in Transaction.unfinished {
                if case .verified(let deal) = result, String(deal.id) == id { await deal.finish() }
            }
            call.resolve()
        }
    }
}
