# Dados do protótipo: o áudio de demonstração (no site, em /arquivos/caixa/) e a caixa do maker.
# O código de ativação da caixa não está no repositório: só o sha256 dele.
class CaixaDeDemonstracao < ActiveRecord::Migration[8.0]
  class Audio < ActiveRecord::Base; self.table_name = "caixa_audios"; end
  class Boneco < ActiveRecord::Base; self.table_name = "caixa_bonecos"; end
  class CaixaReg < ActiveRecord::Base; self.table_name = "caixas"; end

  def up
    audio = Audio.create!(
      titulo: "Demonstração (caixinha de música)",
      url: "https://gbm-historias.pages.dev/arquivos/caixa/demo.mp3",
      bytes: 284_317,
      sha256: "37dfa5001564752b65520262af24cf8f0282c6fdeeb204fb75f7f7663980af82",
      duracao_s: 24
    )
    Boneco.create!(nome: "Boneco de demonstração", caixa_audio_id: audio.id)
    CaixaReg.create!(serie: "GBM-0001", codigo_digest: "f9b7e88e7be141d0955ab0b77ada9df100412d70f9f5448d938943fd4550a682", demo: true)
  end

  def down
    CaixaReg.where(serie: "GBM-0001").delete_all
    Boneco.where(nome: "Boneco de demonstração").delete_all
    Audio.where(titulo: "Demonstração (caixinha de música)").delete_all
  end
end
