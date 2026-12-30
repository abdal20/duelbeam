import Capacitor
import UIKit

class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(TrackerPlugin())
        bridge?.registerPluginInstance(AccountPlugin())
        bridge?.registerPluginInstance(StorePlugin())
    }
}
