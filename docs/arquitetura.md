# Arquitetura do Letfy

A interface usa React Native, TypeScript e Expo Router. O aplicativo mantém no aparelho a biblioteca, as playlists, a preferência de tema e a configuração de busca.

| Camada | Responsabilidade |
| --- | --- |
| [Telas e componentes](../app/) | Busca, biblioteca, playlists e configurações. |
| [Estado da aplicação](../providers/app-provider.tsx) | Coordena biblioteca, fila de downloads e comandos do player. |
| [Catálogo local](../services/local-library.ts) | Persiste faixas e playlists no SQLite e gerencia arquivos locais. |
| [Busca](../services/youtube-search.ts) | Consulta a YouTube Data API v3 com a chave configurada no aparelho. |
| [Módulo Android](../modules/letfy-downloader/) | Executa downloads com WorkManager e yt-dlp e informa o progresso à interface. |
| [Player](../components/mini-player.tsx) | Apresenta o miniplayer, a fila e os controles de reprodução nativa. |

## Da busca à reprodução

A busca retorna metadados do YouTube. Ao pedir um download, a interface acompanha o trabalho executado pelo módulo Android. Quando ele termina, a faixa fica disponível na biblioteca local. A reprodução usa o arquivo no aparelho e pode continuar em segundo plano.

## Dados e distribuição

A chave da YouTube Data API é informada nas configurações e usada nas consultas à API. O projeto não precisa de uma chave para compilar. A demonstração usa um identificador Android separado, com biblioteca e preferências próprias. Instruções de instalação, configuração e build estão no [README](../README.md).
