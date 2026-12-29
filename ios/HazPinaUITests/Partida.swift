import XCTest

/// Entra en un concurso de verdad y contesta. El concurso lo prepara y lo lleva test/moviles/anfitrion.js en el mismo Mac.
final class Partida: XCTestCase {
    private func foto(_ app: XCUIApplication, _ n: String) {
        let a = XCTAttachment(screenshot: app.screenshot()); a.name = n; a.lifetime = .keepAlways; add(a)
    }

    func testJuegaUnaPartida() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-servidor", "http://localhost:3000"]
        app.launch()
        let web = app.webViews.firstMatch
        let codigo = web.textFields.firstMatch
        XCTAssertTrue(codigo.waitForExistence(timeout: 40), "No carga el inicio")
        XCTAssertFalse(web.staticTexts["Tenla a mano en tu iPhone"].exists, "Dentro de la aplicación no se ofrece instalarla")
        foto(app, "1-inicio")
        let quiz = try String(contentsOf: URL(string: "http://localhost:3999/codigo")!, encoding: .utf8)
        codigo.tap(); codigo.typeText(quiz + "\n")
        let entrar = web.buttons["Entrar a jugar"]
        XCTAssertTrue(entrar.waitForExistence(timeout: 20), "No llega a la entrada")
        let nombre = web.textFields.firstMatch
        nombre.tap(); nombre.typeText("Vega\n")
        if entrar.exists && entrar.isHittable { entrar.tap() }
        foto(app, "2-dentro")
        let respuesta = web.buttons.matching(NSPredicate(format: "label CONTAINS 'Tres'")).firstMatch
        XCTAssertTrue(respuesta.waitForExistence(timeout: 30), "No sale la pregunta")
        foto(app, "3-pregunta")
        // El nombre de arriba no queda debajo de la hora ni de la isla.
        let arriba = web.staticTexts["Vega"].firstMatch
        XCTAssertTrue(arriba.exists, "No se ve el nombre")
        XCTAssertGreaterThanOrEqual(arriba.frame.minY, web.frame.minY)
        XCTAssertGreaterThanOrEqual(web.frame.minY, 20, "La web tapa la barra de la hora")
        respuesta.tap()
        let puesto = web.staticTexts.matching(NSPredicate(format: "label CONTAINS 'puesto 1'")).firstMatch
        XCTAssertTrue(puesto.waitForExistence(timeout: 20), "No sale el resultado")
        foto(app, "4-resultado")
        let puntos = try String(contentsOf: URL(string: "http://localhost:3999/puntos")!, encoding: .utf8)
        XCTAssertGreaterThan(Int(puntos) ?? 0, 0, "El servidor no ha dado puntos")
    }
}
