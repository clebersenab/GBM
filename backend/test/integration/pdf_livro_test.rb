require "test_helper"

class PdfLivroTest < ActionDispatch::IntegrationTest
  test "o download usa o PDF digital guardado no site e carimba o nome de quem baixou" do
    a = login("mae@x.com")
    activate!(a)
    t = title("voo")
    t.update!(arquivos: { "digital" => "/arquivos/abc/voo-digital.pdf" })
    url = t.arquivo_url("digital")
    assert_equal "https://gbm-historias.pages.dev/arquivos/abc/voo-digital.pdf", url
    cache = Rails.root.join("tmp", "pdfs", "#{Digest::SHA256.hexdigest(url)}.pdf")
    FileUtils.mkdir_p(cache.dirname)
    File.binwrite(cache, Prawn::Document.new { text "Era uma vez" }.render)

    post "/titles/voo/download", headers: auth
    assert_response :ok
    get URI(response.parsed_body["url"]).path
    assert_response :ok
    assert response.body.start_with?("%PDF")
    assert response.body.bytesize > File.size(cache), "carimbado"
  ensure
    File.delete(cache) if cache && File.exist?(cache)
  end

  test "o admin guarda os endereços dos PDFs e a ficha mostra os três" do
    login("adm@x.com").update!(admin: true)
    t = title("voo")
    patch "/admin/titles/#{t.id}", params: { arquivos: { digital: "/arquivos/x/d.pdf", miolo: "/arquivos/x/m.pdf", capa: "/arquivos/x/c.pdf" } }, headers: auth, as: :json
    assert_response :ok
    assert_equal %w[capa digital miolo], response.parsed_body["arquivos"].keys.sort
  end
end
