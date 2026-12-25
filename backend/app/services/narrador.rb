require "net/http"
require "open3"
require "digest"
require "tmpdir"

# Gera a narração de uma obra com o Gemini TTS, a partir do roteiro guardado na narração.
# Cada fala é um pedido (texto + estilo); as falas de uma página são juntadas com uma pausa curta.
# Todo áudio sai com o volume igualado (-18 LUFS, pico -1,5 dB) e em MP3 CBR 96 kbps, 44,1 kHz, mono
# (o formato da caixa), e vai para o R2. A chave fica em GEMINI_API_KEY e nunca aparece em log.
class Narrador
  API = "https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent".freeze
  LUFS = -18
  PICO = -1.5
  LRA = 11
  class Erro < StandardError; end

  def self.configurado? = ENV["GEMINI_API_KEY"].present? && R2.configurado?

  def initialize(narracao)
    @n = narracao
    @r = narracao.roteiro
    @modelo = narracao.modelo.presence || @r["modelo"].presence || "gemini-3.8-flash-tts"
  end

  # Audição: as páginas de audição em cada voz, para escolher a voz do livro.
  def audicao!
    vozes = Array(@r["vozes_audicao"])
    nums = Array(@r["paginas_audicao"])
    trabalhar("audicao", vozes.size * nums.size) do |dir|
      resultado = {}
      vozes.each do |voz|
        resultado[voz] = nums.map do |num|
          pagina = Array(@r["paginas"]).find { |p| p["pagina"].to_i == num.to_i } or raise Erro, "a página #{num} não está no roteiro"
          wav = pagina_wav(pagina, voz, dir)
          envio = mp3_para_r2(wav, dir, "audicao/#{voz.downcase}-p#{format('%02d', num)}")
          avancar!
          envio.merge(pagina: num.to_i)
        end
      end
      @n.update!(audicao: resultado, status: "pronta")
    end
  end

  # Livro inteiro na voz escolhida: um MP3 por página (para o leitor) e o livro corrido (para a caixa).
  def livro!(voz)
    paginas = Array(@r["paginas"])
    trabalhar("livro", paginas.size + 1) do |dir|
      fim = silencio(@r.dig("silencio", "fim_de_pagina_s") || 1.2, dir)
      corrido = []
      lista = paginas.map do |p|
        wav = pagina_wav(p, voz, dir)
        corrido += [wav, fim]
        envio = mp3_para_r2(wav, dir, "p#{format('%02d', p['pagina'].to_i)}")
        avancar!
        envio.merge(pagina: p["pagina"].to_i)
      end
      livro = mp3_para_r2(juntar(corrido, File.join(dir, "livro.wav")), dir, @n.title.slug)
      @n.update!(voz: voz, modelo: @modelo, paginas: lista, livro_url: livro[:url], livro_bytes: livro[:bytes],
                 livro_sha256: livro[:sha256], livro_duracao_s: livro[:duracao_s], status: "pronta", aprovada_em: nil)
      avancar!
    end
    alinhar! if @n.reload.status == "pronta"
  end

  # Palavras de uma página como o leitor conta: sem as marcas do editor (==, *, !!), separadas por espaço.
  def self.palavras(texto) = texto.to_s.gsub(/==|!!|\*/, "").split(/\s+/).reject(&:empty?)

  # Marca o tempo de cada palavra em cada página (para o leitor acompanhar o áudio palavra por palavra).
  # Não chama o Gemini: só escuta os MP3 já guardados. Se falhar, a narração continua valendo sem as marcas.
  def alinhar!
    textos = @n.title.pages.map(&:text)
    # Não mexe no status: uma narração aprovada continua no leitor enquanto as palavras são marcadas.
    @n.update!(tarefa: "alinhar", progresso: 0, total: @n.paginas.size, erro: nil, tarefa_iniciada_em: Time.current)
    novas = Dir.mktmpdir("alinhar") do |dir|
      @n.paginas.map do |p|
        k = p["pagina"].to_i - 1
        arq = File.join(dir, "p#{k}.mp3")
        File.binwrite(arq, baixar(p["url"]))
        entrada = { audio: arq, palavras: self.class.palavras(textos[k]), idioma: @n.idioma[0, 2] }.to_json
        saida, err, st = Open3.capture3(ENV.fetch("ALINHAR_PYTHON", "python3"), Rails.root.join("bin/alinhar.py").to_s, stdin_data: entrada)
        raise Erro, "não consegui marcar as palavras da página #{k + 1}: #{err.to_s.lines.last.to_s.strip[0, 160]}" unless st.success?
        r = JSON.parse(saida)
        avancar!
        p.merge("palavras" => r["palavras"], "duracao" => r["duracao"])
      end
    end
    @n.update!(paginas: novas, tarefa: nil)
  rescue StandardError => e
    @n.update!(tarefa: nil, erro: "Marcação das palavras: #{e.message.to_s[0, 300]}")
  end

  private

  def baixar(url)
    resp = Net::HTTP.get_response(URI(url))
    raise Erro, "não consegui baixar o áudio de uma página (#{resp.code})" unless resp.is_a?(Net::HTTPSuccess)
    resp.body
  end

  def trabalhar(tarefa, total)
    @n.update!(status: "gerando", tarefa: tarefa, progresso: 0, total: total, erro: nil, tarefa_iniciada_em: Time.current)
    Dir.mktmpdir("narracao") { |dir| yield dir }
    @n.update!(tarefa: nil)
  rescue StandardError => e
    @n.update!(status: "erro", tarefa: nil, erro: e.message.to_s[0, 500])
    raise unless e.is_a?(Erro)
  end

  def avancar! = @n.increment!(:progresso)

  def pagina_wav(pagina, voz, dir)
    base = @r.dig("narradora", "estilo_base").to_s
    pausa = silencio(@r.dig("silencio", "entre_falas_s") || 0.35, dir)
    partes = []
    Array(pagina["falas"]).each_with_index do |f, i|
      partes << pausa if i.positive?
      partes << fala(f["texto"], "#{base} In this moment: #{f['estilo']}.".strip, voz, dir)
    end
    juntar(partes, File.join(dir, "p#{pagina['pagina']}-#{voz}-#{SecureRandom.hex(3)}.wav"))
  end

  def fala(texto, estilo, voz, dir)
    corpo = {
      contents: [{ role: "user", parts: [{ text: texto, speech_metadata: { style: estilo } }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { voice: voz } } }
    }
    arq = File.join(dir, "f-#{Digest::SHA256.hexdigest([texto, estilo, voz, @modelo].join('|'))[0, 16]}.wav")
    return arq if File.exist?(arq)
    6.times do |tentativa|
      uri = URI(format(API, @modelo))
      req = Net::HTTP::Post.new(uri, "Content-Type" => "application/json", "x-goog-api-key" => ENV.fetch("GEMINI_API_KEY"))
      req.body = corpo.to_json
      resp = Net::HTTP.start(uri.host, uri.port, use_ssl: true, read_timeout: 180, open_timeout: 20) { |h| h.request(req) }
      if resp.is_a?(Net::HTTPSuccess)
        dado = JSON.parse(resp.body).dig("candidates", 0, "content", "parts", 0, "inlineData", "data")
        raise Erro, "o Gemini não devolveu áudio para uma fala" if dado.blank?
        File.binwrite(arq, Base64.decode64(dado))
        return arq
      end
      if [429, 500, 502, 503, 504].include?(resp.code.to_i) && tentativa < 5
        sleep(10 * (tentativa + 1))
        next
      end
      msg = (JSON.parse(resp.body).dig("error", "message") rescue nil) || resp.body.to_s[0, 200]
      raise Erro, "o Gemini recusou (#{resp.code}): #{msg}"
    end
  end

  def silencio(seg, dir)
    arq = File.join(dir, "silencio-#{seg}.wav")
    ffmpeg("-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", seg.to_s, "-c:a", "pcm_s16le", arq) unless File.exist?(arq)
    arq
  end

  def juntar(partes, saida)
    lista = "#{saida}.txt"
    File.write(lista, partes.map { |p| "file '#{p}'\n" }.join)
    ffmpeg("-f", "concat", "-safe", "0", "-i", lista, "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", saida)
    saida
  end

  # Volume igualado em duas passadas (loudnorm) e MP3 CBR 96 kbps, 44,1 kHz, mono.
  def mp3(wav, saida)
    _, medida, = Open3.capture3("ffmpeg", "-hide_banner", "-i", wav, "-af", "loudnorm=I=#{LUFS}:TP=#{PICO}:LRA=#{LRA}:print_format=json", "-f", "null", "-")
    m = JSON.parse(medida[medida.rindex("{")..medida.rindex("}")])
    filtro = "loudnorm=I=#{LUFS}:TP=#{PICO}:LRA=#{LRA}:measured_I=#{m['input_i']}:measured_TP=#{m['input_tp']}:" \
             "measured_LRA=#{m['input_lra']}:measured_thresh=#{m['input_thresh']}:offset=#{m['target_offset']}:linear=true"
    ffmpeg("-i", wav, "-af", filtro, "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "96k", "-write_xing", "0", saida)
    saida
  end

  def duracao(arq)
    out, = Open3.capture2("ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", arq)
    out.to_f.round
  end

  def mp3_para_r2(wav, dir, nome)
    arq = mp3(wav, File.join(dir, "#{nome.tr('/', '-')}.mp3"))
    dados = File.binread(arq)
    sha = Digest::SHA256.hexdigest(dados)
    chave = "narracao/#{@n.title.slug}/#{@n.idioma}/#{nome}-#{sha[0, 10]}.mp3"
    R2.enviar(chave, dados, "audio/mpeg")
    { url: R2.url(chave), bytes: dados.bytesize, sha256: sha, duracao_s: duracao(arq) }
  end

  def ffmpeg(*args)
    _, err, st = Open3.capture3("ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args)
    raise Erro, "falha ao montar o áudio: #{err.to_s[0, 200]}" unless st.success?
  end
end
