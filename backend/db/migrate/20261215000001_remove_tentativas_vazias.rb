# Tentativas de quiz sem nenhuma resposta (o livro foi folheado até o fim, sem responder) entravam como 0 acertos
# e, quando eram as primeiras, derrubavam a compreensão. Elas saem, as restantes são renumeradas e o placar
# da estante volta a ser o da última tentativa de verdade.
class RemoveTentativasVazias < ActiveRecord::Migration[8.0]
  def up
    vazias = select_rows("SELECT id, detalhes FROM quiz_attempts").select do |_, d|
      lista = d.is_a?(String) ? JSON.parse(d) : d
      lista.is_a?(Array) && lista.any? && lista.all? { |x| x.is_a?(Hash) && x["resposta"].nil? }
    end.map(&:first)
    return if vazias.empty?

    pares = select_rows("SELECT DISTINCT child_profile_id, title_id FROM quiz_attempts WHERE id IN (#{vazias.join(',')})")
    execute("DELETE FROM quiz_attempts WHERE id IN (#{vazias.join(',')})")
    pares.each do |perfil, titulo|
      ids = select_values("SELECT id FROM quiz_attempts WHERE child_profile_id = #{perfil} AND title_id = #{titulo} ORDER BY numero")
      ids.each { |id| execute("UPDATE quiz_attempts SET numero = numero + 1000 WHERE id = #{id}") }
      ids.each_with_index { |id, i| execute("UPDATE quiz_attempts SET numero = #{i + 1} WHERE id = #{id}") }
      ultima = select_rows("SELECT acertos, total FROM quiz_attempts WHERE child_profile_id = #{perfil} AND title_id = #{titulo} ORDER BY numero DESC LIMIT 1").first
      placar = ultima ? "quiz_score = #{ultima[0]}, quiz_total = #{ultima[1]}" : "quiz_score = NULL, quiz_total = NULL"
      execute("UPDATE reading_entries SET #{placar} WHERE child_profile_id = #{perfil} AND title_id = #{titulo}")
    end
  end

  def down; end
end
