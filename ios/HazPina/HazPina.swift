import AVFoundation
import UIKit
import WebKit

@main
final class Aplicacion: UIResponder, UIApplicationDelegate {
    func application(_ app: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // La música y el presentador suenan aunque el iPhone esté en silencio, como en un reproductor.
        try? AVAudioSession.sharedInstance().setCategory(.playback, options: .mixWithOthers)
        app.isIdleTimerDisabled = true
        return true
    }
}

final class Escena: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private let pagina = Pagina()

    func scene(_ escena: UIScene, willConnectTo s: UISceneSession, options o: UIScene.ConnectionOptions) {
        guard let e = escena as? UIWindowScene else { return }
        if let u = o.userActivities.first?.webpageURL, pagina.esNuestra(u) { pagina.abre(u) }
        let v = UIWindow(windowScene: e)
        v.rootViewController = pagina
        v.makeKeyAndVisible()
        window = v
    }

    // Un QR o un enlace de la web abierto con la cámara del iPhone
    func scene(_ escena: UIScene, continue a: NSUserActivity) {
        if let u = a.webpageURL, pagina.esNuestra(u) { pagina.abre(u) }
    }
}

/// La web de Haz Piña dentro de una aplicación: cámara, fotos, voz, descargas, impresión y enlaces.
final class Pagina: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate {
    private var web: WKWebView!
    private var pendiente: URL?
    private var fallida: URL?
    private var color: NSKeyValueObservation?
    private var descargas: [ObjectIdentifier: URL] = [:]
    private let sinConexion = UIStackView()

    private let servidor: URL = {
        #if DEBUG
        if let s = UserDefaults.standard.string(forKey: "servidor"), let u = URL(string: s) { return u } // -servidor http://… al ejecutar
        #endif
        return URL(string: "https://hazpina.com")!
    }()

    func esNuestra(_ u: URL?) -> Bool { u != nil && u?.scheme == servidor.scheme && u?.host == servidor.host && u?.port == servidor.port }
    func abre(_ u: URL) { if web == nil { pendiente = u } else { web.load(URLRequest(url: u)) } }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(named: "Hoja")
        let c = WKWebViewConfiguration()
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        c.applicationNameForUserAgent = "HazPinaApp/1.0"
        c.userContentController.addUserScript(WKUserScript(source: "window.PinaApp={imprime:function(){webkit.messageHandlers.pina.postMessage('imprime')}};", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        c.userContentController.add(self, name: "pina")
        web = WKWebView(frame: .zero, configuration: c)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.isOpaque = false
        web.backgroundColor = view.backgroundColor
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        NSLayoutConstraint.activate([
            // Arriba y a los lados se respeta la muesca y la hora; abajo, la web ya deja su margen.
            web.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor), web.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor), web.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor)
        ])
        preparaSinConexion()
        // La franja de la hora toma el color de la página, y la hora se pone clara u oscura para que se lea.
        color = web.observe(\.themeColor) { [weak self] w, _ in
            self?.view.backgroundColor = w.themeColor ?? UIColor(named: "Hoja")
            self?.setNeedsStatusBarAppearanceUpdate()
        }
        web.load(URLRequest(url: pendiente ?? servidor.appendingPathComponent("app")))
    }

    override var prefersStatusBarHidden: Bool { grande }
    override var prefersHomeIndicatorAutoHidden: Bool { grande }
    override var preferredStatusBarStyle: UIStatusBarStyle {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        (view.backgroundColor ?? .black).getRed(&r, green: &g, blue: &b, alpha: &a)
        return 0.299 * r + 0.587 * g + 0.114 * b > 0.5 ? .darkContent : .lightContent
    }
    private var grande: Bool { web?.url?.path.hasPrefix("/pantalla/") ?? false }

    // ---------- navegación ----------
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler d: @escaping (WKNavigationActionPolicy) -> Void) {
        let u = a.request.url
        if a.shouldPerformDownload { return d(esNuestra(u) ? .download : .cancel) }
        if a.targetFrame?.isMainFrame == false || esNuestra(u) || u?.absoluteString == "about:blank" { return d(.allow) }
        if let u = u, ["http", "https", "mailto", "tel"].contains(u.scheme?.lowercased() ?? "") { UIApplication.shared.open(u) }
        d(.cancel)
    }

    func webView(_ w: WKWebView, decidePolicyFor r: WKNavigationResponse, decisionHandler d: @escaping (WKNavigationResponsePolicy) -> Void) {
        let adjunto = (r.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition")?.lowercased().hasPrefix("attachment") ?? false
        d(adjunto || !r.canShowMIMEType ? .download : .allow)
    }

    // Los enlaces que piden otra pestaña se abren aquí mismo
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url { if esNuestra(u) { w.load(a.request) } else { UIApplication.shared.open(u) } }
        return nil
    }

    func webView(_ w: WKWebView, didCommit n: WKNavigation!) {
        sinConexion.isHidden = true
        fallida = nil
        setNeedsStatusBarAppearanceUpdate()
        setNeedsUpdateOfHomeIndicatorAutoHidden()
    }

    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) {
        let c = (e as NSError).code
        if c != NSURLErrorCancelled && c != 102 {
            fallida = (e as NSError).userInfo[NSURLErrorFailingURLErrorKey] as? URL
            sinConexion.isHidden = false
        } // 102: la página se ha convertido en descarga
    }

    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }

    private func preparaSinConexion() {
        let t = UILabel(), b = UIButton(type: .system, primaryAction: UIAction(title: "Volver a intentarlo") { [weak self] _ in self?.reintenta() })
        t.text = "No podemos conectar con Haz Piña. Comprueba el wifi o los datos."
        t.textColor = .white
        t.font = .preferredFont(forTextStyle: .title3)
        t.numberOfLines = 0
        t.textAlignment = .center
        b.titleLabel?.font = .preferredFont(forTextStyle: .headline)
        b.tintColor = UIColor(red: 0.965, green: 0.788, blue: 0.055, alpha: 1)
        sinConexion.axis = .vertical
        sinConexion.spacing = 24
        sinConexion.isHidden = true
        sinConexion.backgroundColor = UIColor(named: "Hoja")
        sinConexion.isLayoutMarginsRelativeArrangement = true
        sinConexion.layoutMargins = UIEdgeInsets(top: 24, left: 16, bottom: 24, right: 16)
        sinConexion.layer.cornerRadius = 16
        sinConexion.addArrangedSubview(t)
        sinConexion.addArrangedSubview(b)
        sinConexion.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(sinConexion)
        NSLayoutConstraint.activate([
            sinConexion.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            sinConexion.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 32),
            sinConexion.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -32)
        ])
    }

    private func reintenta() { web.load(URLRequest(url: fallida ?? web.url ?? servidor.appendingPathComponent("app"))) }

    // ---------- cámara, avisos e impresión ----------
    func webView(_ w: WKWebView, requestMediaCapturePermissionFor o: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo, type: WKMediaCaptureType, decisionHandler d: @escaping (WKPermissionDecision) -> Void) {
        d(type == .camera && o.host == servidor.host ? .grant : .deny) // iOS pregunta por su cuenta la primera vez
    }

    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler d: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: m, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Vale", style: .default) { _ in d() })
        present(a, animated: true)
    }

    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler d: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: m, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in d(false) })
        a.addAction(UIAlertAction(title: "Aceptar", style: .default) { _ in d(true) })
        present(a, animated: true)
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.body as? String == "imprime", m.frameInfo.isMainFrame else { return }
        let p = UIPrintInteractionController.shared
        p.printFormatter = web.viewPrintFormatter()
        p.present(from: CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1), in: view, animated: true)
    }

    // ---------- descargas: al terminar se ofrece guardar o compartir ----------
    func webView(_ w: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
    func webView(_ w: WKWebView, navigationResponse r: WKNavigationResponse, didBecome d: WKDownload) { d.delegate = self }

    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename n: String, completionHandler c: @escaping (URL?) -> Void) {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let u = dir.appendingPathComponent(n)
        descargas[ObjectIdentifier(d)] = u
        c(u)
    }

    func downloadDidFinish(_ d: WKDownload) {
        guard let u = descargas.removeValue(forKey: ObjectIdentifier(d)) else { return }
        let a = UIActivityViewController(activityItems: [u], applicationActivities: nil)
        a.popoverPresentationController?.sourceView = view
        a.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        present(a, animated: true)
    }

    func download(_ d: WKDownload, didFailWithError e: Error, resumeData: Data?) {
        descargas.removeValue(forKey: ObjectIdentifier(d))
        let a = UIAlertController(title: nil, message: "No se ha podido descargar.", preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Vale", style: .default))
        present(a, animated: true)
    }
}
