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
end
