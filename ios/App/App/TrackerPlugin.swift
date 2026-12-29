import AVFoundation
import Capacitor
import UIKit
import WebKit

@objc(TrackerPlugin)
public class TrackerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TrackerPlugin"
    public let jsName = "Tracker"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "zoom", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "focus", returnType: CAPPluginReturnPromise)
    ]

    private let camera = PersonCamera()
    private var cameraView: CameraView?

    @objc func start(_ call: CAPPluginCall) {
        let tracking = call.getBool("tracking") ?? true
        AVCaptureDevice.requestAccess(for: .video) { [weak self] allowed in
            guard let self = self else { return }
            guard allowed else {
                call.reject("Camera access is off", "denied")
                return
            }
            DispatchQueue.main.async { self.begin(call, tracking: tracking) }
        }
    }

    private func begin(_ call: CAPPluginCall, tracking: Bool) {
        guard let webView = bridge?.webView, let parent = webView.superview else {
            call.reject("The camera view is not ready", "failed")
            return
        }
        let view = cameraView ?? CameraView(frame: parent.bounds)
        cameraView = view
        view.frame = parent.bounds
        view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.backgroundColor = .black
        parent.insertSubview(view, belowSubview: webView)
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear

        camera.view = view
        camera.onFrame = { [weak self] frame in
            self?.notifyListeners("frame", data: frame)
        }
        camera.start(tracking: tracking) { [weak self] problem in
            DispatchQueue.main.async {
                if let problem = problem {
                    self?.removeView()
                    call.reject(problem, "failed")
                } else {
                    call.resolve(["delay": PersonCamera.showDelay * 1000])
                }
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        camera.stop()
        DispatchQueue.main.async {
            self.removeView()
            call.resolve()
        }
    }

    private func removeView() {
        cameraView?.removeFromSuperview()
        cameraView = nil
        camera.view = nil
        let ink = UIColor(red: 27 / 255, green: 20 / 255, blue: 36 / 255, alpha: 1)
        bridge?.webView?.isOpaque = true
        bridge?.webView?.backgroundColor = ink
        bridge?.webView?.scrollView.backgroundColor = ink
    }

    @objc func zoom(_ call: CAPPluginCall) {
        camera.setZoom(call.getDouble("zoom") ?? 1)
        call.resolve()
    }

    @objc func focus(_ call: CAPPluginCall) {
        if let x = call.getDouble("x"), let y = call.getDouble("y"), let w = call.getDouble("w"), let h = call.getDouble("h") {
            camera.setFocus(CGRect(x: x, y: y, width: w, height: h))
        } else {
            camera.setFocus(nil)
        }
        call.resolve()
    }
}
