# Endereços dos PDFs do livro: digital (o que os pais baixam, carimbado na hora) e os da gráfica (miolo e capa, só no admin).
class AddArquivosToTitles < ActiveRecord::Migration[8.0]
  def change
    add_column :titles, :arquivos, :jsonb, null: false, default: {}
  end
end
