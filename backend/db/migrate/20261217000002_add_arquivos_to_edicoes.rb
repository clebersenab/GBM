# PDFs desta versão (digital, miolo e capa para gráfica), enviados na etapa Para aprovação.
# Ao publicar, substituem os do título.
class AddArquivosToEdicoes < ActiveRecord::Migration[8.0]
  def change
    add_column :edicoes, :arquivos, :jsonb, default: {}, null: false
  end
end
