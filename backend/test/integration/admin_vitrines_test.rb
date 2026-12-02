require "test_helper"

class AdminVitrinesTest < ActionDispatch::IntegrationTest
  test "histórias só com título não aparecem no admin, mas seguem no catálogo" do
    login("adm@x.com").update!(admin: true)
    title("pronta")
    Title.create!(slug: "so-titulo", title: "Só Título", status: "em_edicao", em_breve: true)
    get "/admin/titles", headers: auth
    assert_equal ["pronta"], response.parsed_body["items"].map { |t| t["slug"] }
    assert Title.visible.exists?(slug: "so-titulo")
  end
end
