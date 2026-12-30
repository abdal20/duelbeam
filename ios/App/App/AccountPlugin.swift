import AuthenticationServices
import Capacitor
import CryptoKit
import Security
import UIKit

/// Keeps the player's session in the Keychain and opens Apple's own sign-in sheets.
@objc(AccountPlugin)
public class AccountPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AccountPlugin"
    public let jsName = "Account"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "apple", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "browse", returnType: CAPPluginReturnPromise)
    ]

    private var appleCall: CAPPluginCall?
    private var webSession: ASWebAuthenticationSession?

    private var item: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "beamduel.session", kSecAttrAccount as String: "player"]
    }

    @objc func restore(_ call: CAPPluginCall) {
        var query = item
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var found: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &found) == errSecSuccess, let data = found as? Data, let token = String(data: data, encoding: .utf8) else {
            call.resolve([:])
            return
        }
        call.resolve(["token": token])
    }

    @objc func save(_ call: CAPPluginCall) {
        guard let token = call.getString("token"), let data = token.data(using: .utf8) else {
            call.reject("Nothing to save", "failed")
            return
        }
        SecItemDelete(item as CFDictionary)
        var query = item
        query[kSecValueData as String] = data
        query[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        if SecItemAdd(query as CFDictionary, nil) == errSecSuccess {
            call.resolve()
        } else {
            call.reject("The Keychain did not save the session", "failed")
        }
    }

    @objc func clear(_ call: CAPPluginCall) {
        SecItemDelete(item as CFDictionary)
        call.resolve()
    }

    @objc func apple(_ call: CAPPluginCall) {
        guard let nonce = call.getString("nonce") else {
            call.reject("Something is missing", "failed")
            return
        }
        DispatchQueue.main.async {
            guard self.appleCall == nil else {
                call.reject("A sign-in is already open", "failed")
                return
            }
            self.appleCall = call
            let request = ASAuthorizationAppleIDProvider().createRequest()
            request.requestedScopes = [.email]
            request.nonce = SHA256.hash(data: Data(nonce.utf8)).map { String(format: "%02x", $0) }.joined()
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            controller.performRequests()
        }
    }

    @objc func browse(_ call: CAPPluginCall) {
        guard let text = call.getString("url"), let url = URL(string: text), url.scheme == "https" else {
            call.reject("That address does not work", "failed")
            return
        }
        DispatchQueue.main.async {
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: "beamduel") { [weak self] back, error in
                self?.webSession = nil
                if let back = back {
                    call.resolve(["url": back.absoluteString])
                } else if (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin {
                    call.reject("Closed", "cancelled")
                } else {
                    call.reject("Signing in did not open. Try again.", "failed")
                }
            }
            session.presentationContextProvider = self
            self.webSession = session
            if !session.start() {
                self.webSession = nil
                call.reject("Signing in did not open. Try again.", "failed")
            }
        }
    }
}

extension AccountPlugin: ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding, ASWebAuthenticationPresentationContextProviding {
    private var window: ASPresentationAnchor {
        bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor { window }

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { window }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        let call = appleCall
        appleCall = nil
        guard let person = authorization.credential as? ASAuthorizationAppleIDCredential,
              let data = person.identityToken, let token = String(data: data, encoding: .utf8) else {
            call?.reject("Apple did not answer. Try again.", "failed")
            return
        }
        var answer: [String: Any] = ["idToken": token]
        if let code = person.authorizationCode, let text = String(data: code, encoding: .utf8) { answer["code"] = text }
        call?.resolve(answer)
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        let call = appleCall
        appleCall = nil
        if (error as? ASAuthorizationError)?.code == .canceled {
            call?.reject("Closed", "cancelled")
        } else {
            call?.reject("Sign in with Apple did not work. Try again.", "failed")
        }
    }
}
