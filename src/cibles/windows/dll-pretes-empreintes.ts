/**
 * Écrit par `scripts/construire-dll-windows.mjs --epingler` : ne pas modifier à la main.
 * Les DLL toutes prêtes de la cible Windows, leur taille et leur empreinte SHA-256, compressées puis décompressées.
 */
import type { EmpreintesDllWindows } from './dll-pretes.js';

export const REVISION_DLL_WINDOWS = '1';

export const EMPREINTES_DLL_WINDOWS: EmpreintesDllWindows = {
  optim: {
    x64: {
      'humalis-optim.dll': {
        fichier: 'humalis-optim-win-x64.dll.gz',
        taille: 5395456,
        sha256: 'c651ffb56b3a235aaf0ab865faf5e42e303b1dd7ea0ed1624f6a97b26e08b709',
        tailleCompressee: 2486353,
        sha256Compresse: '3a2ce3992a6352f3015d50ee53619d04b413be2af27e899c6f6406137079047f'
      }
    },
    arm64: {
      'humalis-optim.dll': {
        fichier: 'humalis-optim-win-arm64.dll.gz',
        taille: 4535296,
        sha256: 'c9b09c351f232cc39fc932203ba89f93b435becf6affdae4486587942b09c748',
        tailleCompressee: 2207942,
        sha256Compresse: 'a031039fc2bbdeb99ce036d8bcb03705f98225c356608b2b5b48edd30b5b42a8'
      }
    },
    licences: {
      fichier: 'optim-LICENCES.txt',
      taille: 49480,
      sha256: 'c400dda07c5b93219a322ecdf986aa8da84a821d5af090753564b6e0785e6398'
    }
  },
  ortools: {
    x64: {
      'humalis-ortools.dll': {
        fichier: 'humalis-ortools-win-x64.dll.gz',
        taille: 12751360,
        sha256: 'dd5b85fe173eb266f38db50922e4863bcf8604ced9175625d6c4b5651d240114',
        tailleCompressee: 5795361,
        sha256Compresse: '99e4ea6b0b067c7e99d598cb004bd0f6041994d07a3372033993b509f8902dee'
      }
    },
    arm64: {
      'humalis-ortools.dll': {
        fichier: 'humalis-ortools-win-arm64.dll.gz',
        taille: 11113472,
        sha256: '4462c7496144054f0e9934586d21f9378bb4a44bf5eb5b021606507af6f432b3',
        tailleCompressee: 5359318,
        sha256Compresse: 'b1d840c4bee1750cf86b4d74c186c3d12de1d7e61fa6e8458308499fe60de7e1'
      }
    },
    licences: {
      fichier: 'ortools-LICENCES.txt',
      taille: 77508,
      sha256: '715285637fd1291684f4aff6f08e5c6bb4fe142b2cdf5f62609c360cc1ce37d9'
    }
  },
  symbolique: {
    x64: {
      'humalis-symbolique.dll': {
        fichier: 'humalis-symbolique-win-x64.dll.gz',
        taille: 2426880,
        sha256: '401a26f2bd078d0ca72c375bfa8c18c16a5188b760088e90615bc8cdce1bc1de',
        tailleCompressee: 896290,
        sha256Compresse: 'd2df9a08ee3cc86d1e40b287d8bd7c9c30d16028a91a146312a36505c9b4dda9'
      }
    },
    arm64: {
      'humalis-symbolique.dll': {
        fichier: 'humalis-symbolique-win-arm64.dll.gz',
        taille: 2492928,
        sha256: 'ec07c6352fd7c5597e08e33d8d0820e6b9d52cceb480b8a38754d22329f4250f',
        tailleCompressee: 816451,
        sha256Compresse: 'f5a05db641cb4e7ef1052d13e980db782a8f0163750168b58a52452435e1b487'
      }
    },
    licences: {
      fichier: 'symbolique-LICENCES.txt',
      taille: 45055,
      sha256: '5ef673a3646c5d931d12155e09a0b61c22a12fc86677274cae938d11565f6df9'
    }
  },
  vision: {
    x64: {
      'humalis-vision.dll': {
        fichier: 'humalis-vision-win-x64.dll.gz',
        taille: 29563392,
        sha256: '46ca5f9844a496df8394f366744b1a5ab650e9b67de22c73ed62f8c60ff63b44',
        tailleCompressee: 11004637,
        sha256Compresse: '1e7b9a74bbb77db4c7518a3fe01d8f9af14a9254a84736fa87e417a23c8aeea8'
      }
    },
    arm64: {
      'humalis-vision.dll': {
        fichier: 'humalis-vision-win-arm64.dll.gz',
        taille: 17730048,
        sha256: 'ca636b0f2050ac581f8b846a0f14c3db1504cd77c8eb25454806c47bd279995b',
        tailleCompressee: 6980088,
        sha256Compresse: 'd8be756011a8d46f96f0eb6d9da5785b33b607f69b8d085a4303d3d1c7f2c158'
      }
    },
    licences: {
      fichier: 'vision-LICENCES.txt',
      taille: 58250,
      sha256: '550ddb10b1e4b484535de60e7c663469dde0bdfc87c2bff527051f751e94250f'
    }
  },
  llama: {
    x64: {
      'llama_humalis.dll': {
        fichier: 'llama_humalis-win-x64.dll.gz',
        taille: 14336,
        sha256: 'fb39ffc7176a1c6c6d9705c161bf6cd6506b71993ecbde1821e560ffe853d287',
        tailleCompressee: 6874,
        sha256Compresse: '1e7d51d5d313529bdd06026f355d4d6c274dfd93b03c6488c4579383bf54ecbe'
      },
      'llama_humalis-base.dll': {
        fichier: 'llama_humalis-base-win-x64.dll.gz',
        taille: 4257280,
        sha256: 'a79ff3750440351d139828eacaf4be8984bc535c2b79aa0924e6bbf9555b8251',
        tailleCompressee: 1703083,
        sha256Compresse: 'c3c16a38776637f53ac27604228db55976b863bebeaf398e9ce4072011f3b023'
      },
      'llama_humalis-rapide.dll': {
        fichier: 'llama_humalis-rapide-win-x64.dll.gz',
        taille: 4449280,
        sha256: 'f7681453e6fc347de6147563b48525bd63c40a4178a25d829bebbf782f25b80d',
        tailleCompressee: 1772843,
        sha256Compresse: 'fb9a4918b22446fc8888f291806e9db503f0831f28c1aced15d7711da1c076d6'
      }
    },
    arm64: {
      'llama_humalis.dll': {
        fichier: 'llama_humalis-win-arm64.dll.gz',
        taille: 9728,
        sha256: '8020fa0074181a74ee25a0dc59aaafa8c1c2b1465580a620285353484492b147',
        tailleCompressee: 4279,
        sha256Compresse: 'b6a2efe6533b4c8feaafdcae76fca1123d61c8747152ff2619d23215dd402015'
      },
      'llama_humalis-base.dll': {
        fichier: 'llama_humalis-base-win-arm64.dll.gz',
        taille: 3748864,
        sha256: '4467ac6f17b414a6a39b44864eb6d05d3b2597613204d8cdc2755709f6b5d7de',
        tailleCompressee: 1643077,
        sha256Compresse: '55b4de7c27cebb29972232e4e519a5e7f0d0e2f148bb5f6d64a86022a4d23a1c'
      },
      'llama_humalis-rapide.dll': {
        fichier: 'llama_humalis-rapide-win-arm64.dll.gz',
        taille: 3753472,
        sha256: '25dbd32512471c92b90aac47a21b3e418b0cf73b1604b154658f99774bd42591',
        tailleCompressee: 1644823,
        sha256Compresse: 'd7ce56c639fdf3515df86b113e17be8da37452fb56abd0f45a7d1b7a97ba54fd'
      }
    },
    licences: {
      fichier: 'llama-LICENCES.txt',
      taille: 32003,
      sha256: 'f37e73459ca2f121ae7568a10230cda52099426625796cb6d9da4c3ac2fbdfac'
    }
  },
  whisper: {
    x64: {
      'whisper_humalis.dll': {
        fichier: 'whisper_humalis-win-x64.dll.gz',
        taille: 13824,
        sha256: '799c6d226fe537fffad4720aa2024c62c80ad6fffda7ba6e4b387e21a4a8d3f5',
        tailleCompressee: 6757,
        sha256Compresse: 'f0d79178f41f7d0950e51d94a2359c3cee1e5c53000691bd2c70039386d9ff2f'
      },
      'whisper_humalis-base.dll': {
        fichier: 'whisper_humalis-base-win-x64.dll.gz',
        taille: 1967616,
        sha256: '1b3fe06b7b8a41cf5f1eb81dcc5bae737968280c8b55800a42880ccc33fb1321',
        tailleCompressee: 806655,
        sha256Compresse: 'f7331a828c3b28ce0b00581b8eb19f076cd940a687d15b0ba7694ef55bf9ec47'
      },
      'whisper_humalis-rapide.dll': {
        fichier: 'whisper_humalis-rapide-win-x64.dll.gz',
        taille: 2192384,
        sha256: '8ff57b394dc2c505604a355dc726b392f3a8fdf6e8bf8e83fa97f0e025879c0c',
        tailleCompressee: 886215,
        sha256Compresse: '6c3f7f0417659f92da1dd7abde8621103d9469af11b9a3d1ef4b5abd4bde9b30'
      }
    },
    arm64: {
      'whisper_humalis.dll': {
        fichier: 'whisper_humalis-win-arm64.dll.gz',
        taille: 9216,
        sha256: 'c0fcaa597424ece6fd7d8e7c3083e77cee3202c5cd8e6b8e596514ddd1ac4e81',
        tailleCompressee: 4063,
        sha256Compresse: '96d2ae75088dc5ee99056bdedea48c2869ea888a2b230e2d2661afa772622d97'
      },
      'whisper_humalis-base.dll': {
        fichier: 'whisper_humalis-base-win-arm64.dll.gz',
        taille: 1566208,
        sha256: '340e6862aa3caaeff869436b1ef9509a697d0dfc458e21a83e277bbb2a612963',
        tailleCompressee: 713553,
        sha256Compresse: 'ef84c47aae732977941e03f9edd03efe18ca20c4307f5661526ad86613257db0'
      },
      'whisper_humalis-rapide.dll': {
        fichier: 'whisper_humalis-rapide-win-arm64.dll.gz',
        taille: 1556480,
        sha256: '1cbcbd3b4bac6c41ebb66f2c81f54972392db41cb1aa2944bbf2358bdea671fd',
        tailleCompressee: 704831,
        sha256Compresse: '6622a9a85091ac223a00a227fc0003d75691b486a3715c8876a38e0af8c10f76'
      }
    },
    licences: {
      fichier: 'whisper-LICENCES.txt',
      taille: 32005,
      sha256: 'a526848c2a085ad70f1ec719693df67cf8734a6bab5fd125f3e73794c523d5b4'
    }
  },
  onnx: {
    x64: {
      'onnx_humalis.dll': {
        fichier: 'onnx_humalis-win-x64.dll.gz',
        taille: 26110464,
        sha256: 'b0ba928e3443a8c3d9d3fcdd047a336ec177193c1249a1b4a461dfbdee78ef39',
        tailleCompressee: 9336803,
        sha256Compresse: '374fbc0594a4790edacc8dee1c2210aa8d7a6001ee7a2e20bd088b04bdcca466'
      }
    },
    arm64: {
      'onnx_humalis.dll': {
        fichier: 'onnx_humalis-win-arm64.dll.gz',
        taille: 20199424,
        sha256: '3cc3e9cd6f77b2944f280bc126fd3c1a7e65c8b4592cedee38decfb21d6f299f',
        tailleCompressee: 7676826,
        sha256Compresse: '990916a939625a0c635353a60de8afc5288145754514939ba972b570caa5877f'
      }
    },
    licences: {
      fichier: 'onnx-LICENCES.txt',
      taille: 10,
      sha256: '28e55d1d25cd6e50cf4933c85636299367813225cecd7fd73c88282ed9e2c0d8'
    }
  },
  textures: {
    x64: {
      'textures_humalis.dll': {
        fichier: 'textures_humalis-win-x64.dll.gz',
        taille: 1011712,
        sha256: '082e8aae15fe382c747c7e4939f1521d4c9755d9c1bf7b855d9ff60072d504f8',
        tailleCompressee: 516603,
        sha256Compresse: 'ca94359385482c486dc9c85cdda24bb9d9b5e12614214e71bf485bbb47a859fb'
      }
    },
    arm64: {
      'textures_humalis.dll': {
        fichier: 'textures_humalis-win-arm64.dll.gz',
        taille: 903680,
        sha256: '40396e8bcf73278c5bdd43b2fc3a5efc26e40dd7bf6641acfa7e5e96651f9942',
        tailleCompressee: 478726,
        sha256Compresse: '34345360d3355da81cec04de07c10aa14e8e8fd242e8a93edefae987f8ea123b'
      }
    },
    licences: {
      fichier: 'textures-LICENCES.txt',
      taille: 42254,
      sha256: '97a2c8d71a4864a15efeb4b319afc0365b0ca5b23e10586ab20a4a41b1280dfa'
    }
  }
};
