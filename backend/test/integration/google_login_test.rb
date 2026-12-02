require "test_helper"

class GoogleLoginTest < ActionDispatch::IntegrationTest
  def com_google(dados)
    GoogleToken.singleton_class.alias_method :original, :verificar
    GoogleToken.define_singleton_method(:verificar) { |_c| dados }
    yield
  ensure
    GoogleToken.singleton_class.alias_method :verificar, :original
  end

  test "Google cria a conta (com termos) e depois entra na mesma conta" do
    g = { sub: "g-123", email: "mae@gmail.com", nome: "Maria Silva" }
    com_google(g) do
      post "/auth/google", params: { credential: "x" }
      assert_response :unprocessable_entity, "conta nova precisa aceitar os termos"
      post "/auth/google", params: { credential: "x", accept_terms: true }
      assert_response :created
      assert_equal "Maria Silva", Account.find_by(email: "mae@gmail.com").name
      post "/auth/google", params: { credential: "x" }
      assert_response :ok
    end
  end

  test "Google liga a conta que já existia com o mesmo e-mail" do
    a = Account.create!(email: "pai@gmail.com", password: "senha-segura")
    com_google({ sub: "g-9", email: "pai@gmail.com", nome: "Pai" }) do
      post "/auth/google", params: { credential: "x" }
      assert_response :ok
    end
    assert_equal "g-9", a.reload.google_sub
  end

  test "cadastro junta nome e sobrenome e confere o telefone" do
    post "/auth/signup", params: { first_name: "Ana", last_name: "Lima", email: "ana@x.com", password: "senha-segura", phone: "85 9", accept_terms: true }
    assert_response :unprocessable_entity
    post "/auth/signup", params: { first_name: "Ana", last_name: "Lima", email: "ana@x.com", password: "senha-segura", phone: "(85) 99876-5432", accept_terms: true }
    assert_response :created
    assert_equal "Ana Lima", Account.find_by(email: "ana@x.com").name
    get "/auth/config"
    assert response.parsed_body.key?("google_client_id")
  end
end
