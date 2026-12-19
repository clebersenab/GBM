require "test_helper"

# Tirar da estante só desfaz "quero ler": leitura em andamento ou terminada fica guardada.
class EstanteRemoverTest < ActionDispatch::IntegrationTest
  test "apagar uma obra lida não apaga o registro" do
    pai = login("pai@exemplo.com")
    gi = pai.child_profiles.create!(name: "Gi")
    t1 = title("gi-olha"); t2 = title("moby-dick")
    gi.reading_entries.create!(title: t1, status: "lido", page: 15, pages_total: 15, liked: true)
    gi.reading_entries.create!(title: t2, status: "quero_ler")
    delete "/profiles/#{gi.id}/library/gi-olha", headers: auth
    delete "/profiles/#{gi.id}/library/moby-dick", headers: auth
    assert_equal ["gi-olha"], gi.reading_entries.reload.map { |e| e.title.slug }
    assert gi.reading_entries.first.liked
  end

  test "a situação só avança e a avaliação só vale depois de ler" do
    pai = login("pai@exemplo.com")
    gi = pai.child_profiles.create!(name: "Gi")
    title("gi-olha")
    put "/profiles/#{gi.id}/library/gi-olha", params: { status: "quero_ler", liked: true }, headers: auth, as: :json
    e = gi.reading_entries.first
    assert_equal ["quero_ler", nil], [e.status, e.liked]
    put "/profiles/#{gi.id}/library/gi-olha", params: { status: "lido", page: 15, pages_total: 15 }, headers: auth, as: :json
    put "/profiles/#{gi.id}/library/gi-olha", params: { status: "quero_ler" }, headers: auth, as: :json
    put "/profiles/#{gi.id}/library/gi-olha", params: { status: "lendo", liked: false }, headers: auth, as: :json
    assert_equal ["lido", false], [e.reload.status, e.liked]
  end
end
