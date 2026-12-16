require "test_helper"

# Dados de diagramação das ilustrações: área protegida e análise gravadas pelo admin e entregues ao leitor.
class DiagramacaoTest < ActionDispatch::IntegrationTest
  test "admin grava área protegida e análise, e o leitor recebe por página" do
    admin = login("admin@exemplo.com"); admin.update!(admin: true)
    img = StoredImage.create!(content_type: "image/webp", data: "x" * 40, byte_size: 40)
    t = title("gi-olha")
    t.pages.create!(position: 1, text: "Uma página.", image_id: img.id)

    an = { cores: { base: "hsl(30 40% 55%)", topo: "#a1b2c3" }, mov_y: [1, 2.25, 3], mov_x: [4] }
    patch "/admin/images/#{img.id}", params: { protegida: [0.1, 0.9, 0.05, 0.6], analise: an }, headers: auth, as: :json
    assert_response :ok
    assert_equal [0.1, 0.9, 0.05, 0.6], img.reload.protegida
    assert_equal "hsl(30 40% 55%)", img.analise["cores"]["base"]
    assert_equal [1.0, 2.3, 3.0], img.analise["mov_y"]

    patch "/admin/images/#{img.id}", params: { protegida: [0.9, 0.1, 0, 1] }, headers: auth, as: :json
    assert_response :unprocessable_entity
    patch "/admin/images/#{img.id}", params: { analise: { cores: { base: "red;}" } } }, headers: auth, as: :json
    assert_response :unprocessable_entity

    activate!(admin)
    get "/titles/gi-olha/read", headers: auth
    assert_response :ok
    pg = response.parsed_body["paginas"].first
    assert_equal [0.1, 0.9, 0.05, 0.6], pg["protegida"]
    assert_equal "#a1b2c3", pg["analise"]["cores"]["topo"]
  end

  test "destaques do texto só aparecem no leitor" do
    t = title("gi-olha")
    t.pages.create!(position: 1, text: "— *Gi, olha!* E !!Tum!!!")
    assert_equal "— Gi, olha! E Tum!", Title.sem_marcas(t.pages.first.text)
    assert_equal "— Gi, olha! E Tum!", t.public_view("http://x")[:amostra].first[:texto]
    assert_equal "— *Gi, olha!* E !!Tum!!!", t.reader_view("http://x")[:paginas].first[:texto]
  end

  test "quem não é da equipe não grava" do
    login("pai@exemplo.com")
    img = StoredImage.create!(content_type: "image/webp", data: "x" * 40, byte_size: 40)
    patch "/admin/images/#{img.id}", params: { protegida: [0, 1, 0, 1] }, headers: auth, as: :json
    assert_response :forbidden
    assert_nil img.reload.protegida
  end
end
