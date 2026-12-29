import AVFoundation
import CoreImage
import QuartzCore
import UIKit
import Vision

final class CameraView: UIView {
    override class var layerClass: AnyClass {
        return AVSampleBufferDisplayLayer.self
    }

    private var display: AVSampleBufferDisplayLayer? {
        return layer as? AVSampleBufferDisplayLayer
    }

    func show(_ buffer: CMSampleBuffer) {
        guard let display = display else { return }
        display.videoGravity = .resizeAspectFill
        if display.status == .failed {
            display.flush()
        }
        if let list = CMSampleBufferGetSampleAttachmentsArray(buffer, createIfNecessary: true), CFArrayGetCount(list) > 0 {
            let options = unsafeBitCast(CFArrayGetValueAtIndex(list, 0), to: CFMutableDictionary.self)
            CFDictionarySetValue(
                options,
                Unmanaged.passUnretained(kCMSampleAttachmentKey_DisplayImmediately).toOpaque(),
                Unmanaged.passUnretained(kCFBooleanTrue).toOpaque()
            )
        }
        display.enqueue(buffer)
    }
}

final class PersonCamera: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    static let showDelay = 0.07

    weak var view: CameraView?
    var onFrame: (([String: Any]) -> Void)?

    private let session = AVCaptureSession()
    private let output = AVCaptureVideoDataOutput()
    private let sessionQueue = DispatchQueue(label: "beamduel.session")
    private let frameQueue = DispatchQueue(label: "beamduel.frames", qos: .userInteractive)
    private let visionQueue = DispatchQueue(label: "beamduel.vision", qos: .userInteractive)
    private var device: AVCaptureDevice?
    private var configured = false

    private var busy = false
    private var tracking = true
    private var focus: CGRect?
    private var zoomLevel = 1.0
    private var count = 0

    private let bodies = VNDetectHumanBodyPoseRequest()
    private let closeBodies = VNDetectHumanBodyPoseRequest()
    private let humans: VNDetectHumanRectanglesRequest = {
        let request = VNDetectHumanRectanglesRequest()
        request.upperBodyOnly = false
        return request
    }()

    private static let joints: [VNHumanBodyPoseObservation.JointName] = [
        .nose, .leftEye, .rightEye, .leftEar, .rightEar,
        .leftShoulder, .rightShoulder, .leftElbow, .rightElbow, .leftWrist, .rightWrist,
        .leftHip, .rightHip, .leftKnee, .rightKnee, .leftAnkle, .rightAnkle
    ]

    func start(tracking: Bool, done: @escaping (String?) -> Void) {
        frameQueue.async {
            self.tracking = tracking
            self.focus = nil
        }
        sessionQueue.async {
            if !self.configured {
                if let problem = self.configure() {
                    done(problem)
                    return
                }
                self.configured = true
            }
            if !self.session.isRunning {
                self.session.startRunning()
            }
            done(self.session.isRunning ? nil : "The camera did not start")
        }
    }

    func stop() {
        sessionQueue.async {
            if self.session.isRunning {
                self.session.stopRunning()
            }
        }
    }

    func setFocus(_ area: CGRect?) {
        frameQueue.async { self.focus = area }
    }

    func setZoom(_ level: Double) {
        sessionQueue.async {
            guard let device = self.device else { return }
            let wanted = max(1.0, min(level, Double(device.activeFormat.videoMaxZoomFactor)))
            do {
                try device.lockForConfiguration()
                device.videoZoomFactor = CGFloat(wanted)
                device.unlockForConfiguration()
                self.frameQueue.async { self.zoomLevel = wanted }
            } catch {
                return
            }
        }
    }

    private func configure() -> String? {
        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back) else {
            return "No back camera was found"
        }
        guard let input = try? AVCaptureDeviceInput(device: device) else {
            return "The camera is in use"
        }
        session.beginConfiguration()
        defer { session.commitConfiguration() }
        session.sessionPreset = session.canSetSessionPreset(.hd1920x1080) ? .hd1920x1080 : .high
        guard session.canAddInput(input), session.canAddOutput(output) else {
            return "The camera could not be set up"
        }
        session.addInput(input)
        output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
        output.alwaysDiscardsLateVideoFrames = true
        output.setSampleBufferDelegate(self, queue: frameQueue)
        session.addOutput(output)
        if let connection = output.connection(with: .video) {
            if #available(iOS 17.0, *) {
                if connection.isVideoRotationAngleSupported(90) {
                    connection.videoRotationAngle = 90
                }
            } else {
                connection.videoOrientation = .portrait
            }
            if connection.isVideoStabilizationSupported {
                connection.preferredVideoStabilizationMode = .off
            }
        }
        self.device = device
        return nil
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        let taken = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sampleBuffer))
        let wait = max(0, min(PersonCamera.showDelay, taken + PersonCamera.showDelay - CACurrentMediaTime()))
        DispatchQueue.main.asyncAfter(deadline: .now() + wait) { [weak self] in
            self?.view?.show(sampleBuffer)
        }
        guard tracking, !busy, let pixels = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        busy = true
        count += 1
        let area = focus
        let level = zoomLevel
        let number = count
        let fov = Double(device?.activeFormat.videoFieldOfView ?? 65)
        visionQueue.async { [weak self] in
            guard let self = self else { return }
            autoreleasepool {
                self.analyse(pixels, taken: taken, area: area, zoom: level, fov: fov, number: number)
            }
            self.frameQueue.async { self.busy = false }
        }
    }

    private struct Found {
        var pose: [Double]
        var near: Bool
    }

    private func analyse(_ pixels: CVPixelBuffer, taken: Double, area: CGRect?, zoom: Double, fov: Double, number: Int) {
        let started = CACurrentMediaTime()
        let width = CVPixelBufferGetWidth(pixels)
        let height = CVPixelBufferGetHeight(pixels)
        let handler = VNImageRequestHandler(cvPixelBuffer: pixels, orientation: .up, options: [:])
        do {
            try handler.perform([bodies, humans])
        } catch {
            return
        }
        let image = CIImage(cvPixelBuffer: pixels)
        var found = (bodies.results ?? []).prefix(6).map { Found(pose: points($0, in: CGRect(x: 0, y: 0, width: 1, height: 1)), near: false) }
        if let area = area, let crop = cut(image, area, width, height) {
            let close = VNImageRequestHandler(ciImage: crop, orientation: .up, options: [:])
            if (try? close.perform([closeBodies])) != nil {
                found += (closeBodies.results ?? []).prefix(4).map { Found(pose: points($0, in: area), near: true) }
            }
        }
        let boxes = (humans.results ?? []).prefix(6).map { item -> (CGRect, Double) in
            let b = item.boundingBox
            return (CGRect(x: b.minX, y: 1 - b.maxY, width: b.width, height: b.height), Double(item.confidence))
        }

        let describe = found.count > 1 || boxes.count > 1 || number % 4 == 0
        var prints = 0
        func details(_ body: CGRect) -> [String: Any] {
            guard describe, prints < 5 else { return [:] }
            prints += 1
            var out: [String: Any] = [:]
            if let print = appearance(image, body, width, height) {
                out["print"] = print
                out["look"] = colors(pixels, body, width, height)
            }
            return out
        }

        let poses = found.map { item -> [String: Any] in
            var out: [String: Any] = ["p": item.pose, "near": item.near]
            if let body = chest(item.pose) {
                out.merge(details(body)) { first, _ in first }
            }
            return out
        }
        let areas = boxes.map { box, confidence -> [String: Any] in
            var out: [String: Any] = ["x": Double(box.minX), "y": Double(box.minY), "w": Double(box.width), "h": Double(box.height), "c": confidence]
            if found.isEmpty {
                let body = CGRect(x: box.minX + box.width * 0.2, y: box.minY + box.height * 0.18, width: box.width * 0.6, height: box.height * 0.36)
                out.merge(details(body)) { first, _ in first }
            }
            return out
        }

        let now = CACurrentMediaTime()
        onFrame?([
            "age": (now - taken) * 1000,
            "ms": (now - started) * 1000,
            "w": width,
            "h": height,
            "fov": fov,
            "zoom": zoom,
            "poses": poses,
            "boxes": areas
        ])
    }

    private func points(_ body: VNHumanBodyPoseObservation, in area: CGRect) -> [Double] {
        guard let all = try? body.recognizedPoints(.all) else { return [] }
        var out: [Double] = []
        out.reserveCapacity(PersonCamera.joints.count * 3)
        for name in PersonCamera.joints {
            if let point = all[name], point.confidence > 0 {
                let x = Double(area.minX) + Double(point.location.x) * Double(area.width)
                let y = Double(area.minY) + (1 - Double(point.location.y)) * Double(area.height)
                out.append((x * 100000).rounded() / 100000)
                out.append((y * 100000).rounded() / 100000)
                out.append((Double(point.confidence) * 100).rounded() / 100)
            } else {
                out.append(contentsOf: [0, 0, 0])
            }
        }
        return out
    }

    private func chest(_ pose: [Double]) -> CGRect? {
        func joint(_ index: Int) -> CGPoint? {
            guard pose.count >= index * 3 + 3, pose[index * 3 + 2] > 0.25 else { return nil }
            return CGPoint(x: pose[index * 3], y: pose[index * 3 + 1])
        }
        guard let left = joint(5), let right = joint(6) else { return nil }
        let across = abs(left.x - right.x)
        let top = min(left.y, right.y)
        var bottom = top + max(across * 0.9, 0.04)
        if let hip = joint(11) ?? joint(12) {
            bottom = max(top + 0.03, hip.y)
        }
        let wide = max(across, (bottom - top) * 0.45)
        let middle = (left.x + right.x) / 2
        return CGRect(x: middle - wide * 0.55, y: top, width: wide * 1.1, height: bottom - top)
    }

    private func cut(_ image: CIImage, _ area: CGRect, _ width: Int, _ height: Int) -> CIImage? {
        let w = CGFloat(width)
        let h = CGFloat(height)
        let frame = CGRect(x: area.minX * w, y: (1 - area.maxY) * h, width: area.width * w, height: area.height * h)
        guard image.extent.contains(CGPoint(x: frame.midX, y: frame.midY)), frame.width > 24, frame.height > 24 else { return nil }
        return image.clampedToExtent().cropped(to: frame).transformed(by: CGAffineTransform(translationX: -frame.minX, y: -frame.minY))
    }

    private func appearance(_ image: CIImage, _ body: CGRect, _ width: Int, _ height: Int) -> String? {
        guard let crop = cut(image, body, width, height) else { return nil }
        let request = VNGenerateImageFeaturePrintRequest()
        request.imageCropAndScaleOption = .scaleFill
        let handler = VNImageRequestHandler(ciImage: crop, orientation: .up, options: [:])
        guard (try? handler.perform([request])) != nil,
              let result = request.results?.first as? VNFeaturePrintObservation,
              result.elementType == .float else { return nil }
        let values: [Float] = result.data.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
        let peak = values.reduce(Float(0)) { max($0, abs($1)) }
        guard peak > 0 else { return nil }
        var bytes = Data(capacity: values.count)
        for value in values {
            let level = Int8(max(-127, min(127, (value / peak * 127).rounded())))
            bytes.append(UInt8(bitPattern: level))
        }
        return bytes.base64EncodedString()
    }

    private func colors(_ pixels: CVPixelBuffer, _ body: CGRect, _ width: Int, _ height: Int) -> [Double] {
        var bins = [Double](repeating: 0, count: 17)
        CVPixelBufferLockBaseAddress(pixels, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(pixels, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(pixels) else { return bins }
        let row = CVPixelBufferGetBytesPerRow(pixels)
        let bytes = base.assumingMemoryBound(to: UInt8.self)
        var total = 0.0
        for j in 0..<14 {
            for i in 0..<14 {
                let x = Int((Double(body.minX) + Double(body.width) * (0.15 + 0.7 * Double(i) / 13)) * Double(width))
                let y = Int((Double(body.minY) + Double(body.height) * (0.1 + 0.8 * Double(j) / 13)) * Double(height))
                guard x >= 0, y >= 0, x < width, y < height else { continue }
                let at = y * row + x * 4
                let b = Double(bytes[at])
                let g = Double(bytes[at + 1])
                let r = Double(bytes[at + 2])
                let high = max(r, max(g, b))
                let range = high - min(r, min(g, b))
                total += 1
                if high < 34 {
                    bins[16] += 1
                } else if range < high * 0.22 {
                    bins[12 + min(3, Int(high) >> 6)] += 1
                } else {
                    var hue: Double
                    if high == r {
                        hue = (g - b) / range
                        if hue < 0 { hue += 6 }
                    } else if high == g {
                        hue = (b - r) / range + 2
                    } else {
                        hue = (r - g) / range + 4
                    }
                    let slot = hue * 2
                    let part = slot - slot.rounded(.down)
                    let low = Int(slot) % 12
                    bins[low] += 1 - part
                    bins[(low + 1) % 12] += part
                }
            }
        }
        guard total > 0 else { return bins }
        return bins.map { (($0 / total) * 1000).rounded() / 1000 }
    }
}
