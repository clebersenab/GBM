import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        GBMBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

// GBM: a página inteira não "puxa e volta" (sem isso, no fim da rolagem as barras fixas subiam junto),
// e o conteúdo vai até as bordas: as margens do relógio e da barra de gestos ficam por conta do CSS (env(safe-area-inset-*)).
// A rolagem de dentro de cada aba continua com o efeito normal do iOS.
class GBMBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        webView?.scrollView.bounces = false
        webView?.scrollView.alwaysBounceVertical = false
        webView?.scrollView.contentInsetAdjustmentBehavior = .never
    }
}
