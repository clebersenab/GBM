require "test_helper"

class AdminOrganizacaoTest < ActionDispatch::IntegrationTest
  setup do
    login("adm@x.com").update!(admin: true)
    @a = title("alice-1"); @a.update!(obra_mae: { "tipo" => "livro" }, capa_path: "images/capas/a.webp")
    @b = title("alice-2"); @b.update!(obra_mae: { "tipo" => "livro" }, capa_path: "images/capas/b.webp")
    @f = title("filme"); @f.update!(obra_mae: { "tipo" => "filme" }, valores: ["Fé"])
  end

  test "box guarda a ordem de leitura e o catálogo devolve volume" do
    post "/admin/grupos", params: { titulo: "Alice", tipo: "box", titulos: %w[alice-2 alice-1] }, headers: auth
    assert_response :created
    assert_equal "box-alice", response.parsed_body["id"]
    get "/catalog"
    c = response.parsed_body
    assert_equal %w[alice-2 alice-1], c["grupos"].first["titulos"]
    a2 = c["titulos"].find { |t| t["id"] == "alice-2" }
    assert_equal ["box-alice", 1], [a2["box"], a2["volume"]]
  end

  test "coleção lista os livros e cada livro sabe suas coleções" do
    post "/admin/grupos", params: { titulo: "Heróis", tipo: "colecao", titulos: %w[filme alice-1] }, headers: auth
    get "/catalog"
    assert_equal ["colecao-herois"], response.parsed_body["titulos"].find { |t| t["id"] == "filme" }["colecoes"]
  end

  test "fileira sugere pela regra e respeita inclusões e exclusões" do
    post "/admin/fileiras", params: { nome: "Clássicos", descricao: "Livros clássicos.", regra: { tipo: "obra_tipo", valor: "livro" }, landing: true }, headers: auth
    f = response.parsed_body
    assert_equal %w[alice-1 alice-2], f["membros"].sort
    patch "/admin/fileiras/#{f['id']}", params: { incluidos: ["filme"], excluidos: ["alice-2"] }, headers: auth
    assert_equal %w[alice-1 filme], response.parsed_body["membros"].sort
    get "/catalog"
    c = response.parsed_body
    assert_includes c["fileiras_landing"], "Clássicos"
    assert_equal ["Clássicos"], c["titulos"].find { |t| t["id"] == "filme" }["fileiras"]
    assert_equal [], c["titulos"].find { |t| t["id"] == "alice-2" }["fileiras"]
  end

  test "vitrine: livros com capa entram sozinhos e o admin tira ou põe" do
    patch "/admin/vitrine", params: { excluidos: ["alice-2"], incluidos: [] }, headers: auth
    assert_equal ["alice-1"], response.parsed_body["membros"]
    get "/catalog"
    v = response.parsed_body["titulos"].to_h { |t| [t["id"], t["vitrine"]] }
    assert_equal({ "alice-1" => true, "alice-2" => false, "filme" => false }, v)
  end

  test "só admin mexe" do
    login("pai2@x.com")
    get "/admin/grupos", headers: auth
    assert_response :forbidden
  end
end
