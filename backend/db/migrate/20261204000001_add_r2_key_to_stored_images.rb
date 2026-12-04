# Chave do arquivo no Cloudflare R2. Vazia = a imagem ainda está só no banco.
class AddR2KeyToStoredImages < ActiveRecord::Migration[8.0]
  def change
    add_column :stored_images, :r2_key, :string
  end
end
