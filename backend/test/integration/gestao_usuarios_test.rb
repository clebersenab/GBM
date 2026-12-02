require "test_helper"

class GestaoUsuariosTest < ActionDispatch::IntegrationTest
  setup do
    login("adm@x.com").update!(admin: true)
    @adm = auth
    Plan.find_or_create_by!(slug: "mensal") { |p| p.nome = "Mensal"; p.preco_centavos = 1990; p.meses = 1; p.recorrente = true; p.ativo = true }
  end

  test "admin cadastra família, edita, ajusta e encerra a assinatura" do
    post "/admin/pais", params: { first_name: "Rui", last_name: "Lima", email: "rui@x.com", phone: "85999998888", password: "senha-inicial" }, headers: @adm, as: :json
    assert_response :created
    id = response.parsed_body["id"]
    patch "/admin/pais/#{id}", params: { nome: "Rui Lima Jr", telefone: "85988887777" }, headers: @adm, as: :json
    assert_equal "Rui Lima Jr", response.parsed_body["nome"]
    post "/admin/pais/#{id}/assinatura", params: { acao: "ajustar", plano: "mensal", ate: 2.months.from_now.to_date.to_s }, headers: @adm, as: :json
    assert_equal "ativa", response.parsed_body["assinatura"]["status"]
    post "/admin/pais/#{id}/assinatura", params: { acao: "cancelar_renovacao" }, headers: @adm, as: :json
    assert response.parsed_body["assinatura"]["renovacao_cancelada_em"]
    post "/admin/pais/#{id}/assinatura", params: { acao: "encerrar" }, headers: @adm, as: :json
    assert_equal "cancelada", response.parsed_body["assinatura"]["status"]
    post "/auth/login", params: { email: "rui@x.com", password: "senha-inicial" }
    assert_response :ok
  end

  test "equipe: cria pessoa com funções, filtra por perfil e solta histórias ao tirar a função" do
    post "/admin/equipe", params: { first_name: "Lia", last_name: "Souza", email: "lia@x.com", password: "senha-inicial", perfil: "escritor" }, headers: @adm, as: :json
    assert_response :created
    lia = Account.find_by(email: "lia@x.com")
    assert lia.editor? && lia.escritor?
    get "/admin/equipe?perfil=escritor", headers: @adm
    assert_equal ["lia@x.com"], response.parsed_body["pessoas"].map { |p| p["email"] }
    e = Edicao.create!(title: title("x"), titulo: "X", etapa: "escrita", escritor: lia)
    patch "/admin/equipe/#{lia.id}", params: { perfil: "ilustrador" }, headers: @adm, as: :json
    assert_nil e.reload.escritor_id
    post "/admin/equipe", params: { email: "lia@x.com", perfil: "admin" }, headers: @adm, as: :json
    lia.reload
    assert lia.admin? && !lia.ilustrador? && !lia.editor?, "conta que já existe troca de perfil; um perfil só"
  end
end
