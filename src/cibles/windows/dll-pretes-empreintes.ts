/**
 * Écrit par `scripts/construire-dll-windows.mjs --epingler` : ne pas modifier à la main.
 * Les DLL toutes prêtes de la cible Windows, leur taille et leur empreinte SHA-256, compressées puis décompressées.
 */
import type { EmpreintesDllWindows } from './dll-pretes.js';

export const REVISION_DLL_WINDOWS = '1';

export const EMPREINTES_DLL_WINDOWS: EmpreintesDllWindows = {
  optim: {
    sources: '92302dc6e3b9afe2103993d4e16bab6f5ca4c9674293f2560cf622d49df4b6de',
    x64: {
      'humalis-optim.dll': {
        fichier: 'humalis-optim-win-x64.dll.gz',
        taille: 5395456,
        sha256: '9d28ed9dfce00992bbf644fcf5059bc481a1616a24158a2ccee6490e5436e82b',
        tailleCompressee: 2486398,
        sha256Compresse: '96e25117fc850ecc16fdcf09a8a64db300878b9cb3bc8f172cd059f88518bfa1'
      }
    },
    arm64: {
      'humalis-optim.dll': {
        fichier: 'humalis-optim-win-arm64.dll.gz',
        taille: 4535296,
        sha256: '1f5c5c0578203b758f2813bc6722bc136f1cf3c7c950f241b4ede7615937d5c5',
        tailleCompressee: 2208007,
        sha256Compresse: 'a05051bfa59add1d6a131f3825f2862920352d5ee0bd5442a83e4e51759be39f'
      }
    },
    licences: {
      fichier: 'optim-LICENCES.txt',
      taille: 49480,
      sha256: 'c400dda07c5b93219a322ecdf986aa8da84a821d5af090753564b6e0785e6398'
    }
  },
  ortools: {
    sources: '3ccb79d6cdff92febce18da080b2019fe1a23f49c8f6d7b8f7fb45fd92f24448',
    x64: {
      'humalis-ortools.dll': {
        fichier: 'humalis-ortools-win-x64.dll.gz',
        taille: 12751360,
        sha256: '951e2cadf4870f6799eb7f3d47dbdcbbb553f4f47dde8922ae0764bb2d2c8c9d',
        tailleCompressee: 5796070,
        sha256Compresse: '66ece7e0f8c627e442af0ef941ff9faf629a52a67b48ec16b75d85fd3c4b19ed'
      }
    },
    arm64: {
      'humalis-ortools.dll': {
        fichier: 'humalis-ortools-win-arm64.dll.gz',
        taille: 11113984,
        sha256: '8006003f1dc5f45490f18213e19d944df017ea896210f134078546a230c773f2',
        tailleCompressee: 5360644,
        sha256Compresse: 'cdce3e20f4a432cd1c8629827c6c4bb51a9580659b4925ec7ad839d0be9f5c87'
      }
    },
    licences: {
      fichier: 'ortools-LICENCES.txt',
      taille: 77508,
      sha256: '715285637fd1291684f4aff6f08e5c6bb4fe142b2cdf5f62609c360cc1ce37d9'
    }
  },
  symbolique: {
    sources: '6a40bd4cb0a3df64abb81b0494a757e18c2616b452aed45b8983e088f7b70741',
    x64: {
      'humalis-symbolique.dll': {
        fichier: 'humalis-symbolique-win-x64.dll.gz',
        taille: 2440192,
        sha256: '2295cbb2c59d9f91f88bfab4ef8374b89a406ca82b35fbeee8db6518c4ff053b',
        tailleCompressee: 902384,
        sha256Compresse: 'b05edb8b7a9ea52031776f98dd1acad3043cef08f1c8464817a3ecce83eab7f2'
      }
    },
    arm64: {
      'humalis-symbolique.dll': {
        fichier: 'humalis-symbolique-win-arm64.dll.gz',
        taille: 2504704,
        sha256: 'dc8d98a8b5fcbe9a84a8a9cf5fd177d144b3d427c4d96ffe0a4b909e818d5756',
        tailleCompressee: 823300,
        sha256Compresse: '24d0c808d7c6505456cfea963dcff795ac0bf26315a6f668e8e55ec5dc98ecc7'
      }
    },
    licences: {
      fichier: 'symbolique-LICENCES.txt',
      taille: 45055,
      sha256: '5ef673a3646c5d931d12155e09a0b61c22a12fc86677274cae938d11565f6df9'
    }
  },
  vision: {
    sources: '6216fd48d2d0bf93426e12c956c3497c0596f18df32aa2c196b732d032a2c83f',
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
        sha256: 'b45f92099dc01bb3d7cf99a3001f8476cc24ca3c9af2adf4d9a1372d46fcbfb9',
        tailleCompressee: 6980020,
        sha256Compresse: '2894ecb7284c0ab30eb1a400841711b3d15e34c6d6ddb9469a12eb8b5ec1ec3a'
      }
    },
    licences: {
      fichier: 'vision-LICENCES.txt',
      taille: 93620,
      sha256: '3c4b53047c45b3b7f64f9be3f825e18933af9b4b3a21a45f256de646df17e3c5'
    }
  },
  llama: {
    sources: '6e8445e4a5a90306a0d0b0dfeb7516ae1f3dba9cafce3fd74507792ac4ab6bb6',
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
        taille: 4271104,
        sha256: 'ebf7527c48a329155be860082d8b057f8705883e5f611715fcdcafcddc3838d0',
        tailleCompressee: 1708628,
        sha256Compresse: 'd7e55190cad0a9ae519dc829deab53ae0b9b14231cc9a063a80095c453340225'
      },
      'llama_humalis-rapide.dll': {
        fichier: 'llama_humalis-rapide-win-x64.dll.gz',
        taille: 4462592,
        sha256: '240726061eccbc325784a3d3586e7aa73f11d15e38c5fb9d2faac003cb36ef2a',
        tailleCompressee: 1779122,
        sha256Compresse: '9d52b73b6a9ff599d1fb2d392e0137082c2c35d7d4a0ddfe1700aa391a04c60a'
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
        taille: 3760640,
        sha256: 'c02f0f708a715b13e9de1968408e08c6b9bc12298d2d05eb97511393198ff018',
        tailleCompressee: 1649143,
        sha256Compresse: 'ee9ca8b3ec77aba5a5cb62e7c013604b8e733dc21a9428fc7fe5806b0aaf4700'
      },
      'llama_humalis-rapide.dll': {
        fichier: 'llama_humalis-rapide-win-arm64.dll.gz',
        taille: 3764736,
        sha256: 'a4439d1f19ef5cac59473c637f2bd60c0b543685927da97fd9e9a006de2a84b9',
        tailleCompressee: 1650747,
        sha256Compresse: 'bd550be191558651d822811d370f1d1662983c2a98e9c2318f5f1837864cb989'
      }
    },
    licences: {
      fichier: 'llama-LICENCES.txt',
      taille: 32003,
      sha256: 'f37e73459ca2f121ae7568a10230cda52099426625796cb6d9da4c3ac2fbdfac'
    }
  },
  whisper: {
    sources: '91784594fc177a9dc133bdef663dddd4c4fb2759b1a6110a5761b96d7e449cef',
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
        taille: 1968640,
        sha256: '782e1b9631c15d87f8c71c00d3073548616fa001381c4395181bedab13307144',
        tailleCompressee: 807160,
        sha256Compresse: '93a6c992e4c38cc26a4f1eda4431b72e5d3b19d4eb0f0741171c9acc15bd0f1e'
      },
      'whisper_humalis-rapide.dll': {
        fichier: 'whisper_humalis-rapide-win-x64.dll.gz',
        taille: 2193408,
        sha256: '803206c1b6d2c0ba5a0c02979f43cc7e43083002e7067d808b516f70e1dc97da',
        tailleCompressee: 886690,
        sha256Compresse: '444905a3820c5f17e4b8fd3d87914c8e0b6f00af0f46545acebefc50f7c16ee0'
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
        taille: 1567744,
        sha256: 'ea1f8d645b50606593a9dddc5d753c0a6c945ff881a63a0f486f942b1fe63f0a',
        tailleCompressee: 714146,
        sha256Compresse: '57618c96309acfa704a39b6323b6d7d00635c0392de21cb528223238df3c1ae9'
      },
      'whisper_humalis-rapide.dll': {
        fichier: 'whisper_humalis-rapide-win-arm64.dll.gz',
        taille: 1556992,
        sha256: '04711ee95f969c31bcf0cd853f55ab4f88dd18750913d0bca9a47bac10ed0f76',
        tailleCompressee: 705293,
        sha256Compresse: 'd39ce004d4ea459201b42e3c81e92501011a20472def7c2d30e6812f4e973aca'
      }
    },
    licences: {
      fichier: 'whisper-LICENCES.txt',
      taille: 32005,
      sha256: 'a526848c2a085ad70f1ec719693df67cf8734a6bab5fd125f3e73794c523d5b4'
    }
  },
  onnx: {
    sources: 'c54d813189eef37bb53e98811f5ba79bf132e485a2c3cd84a0ce8f8c8f724825',
    x64: {
      'onnx_humalis.dll': {
        fichier: 'onnx_humalis-win-x64.dll.gz',
        taille: 26092544,
        sha256: '9703064e69bc39cc2cdc13c09a4c36879b8c44ef55baa6909d85adc2a5464280',
        tailleCompressee: 9531046,
        sha256Compresse: '57ead3fa4f189880c8f9b0a34b4cd87fa3cbc9b89cd74079ade563652369a4fe'
      }
    },
    arm64: {
      'onnx_humalis.dll': {
        fichier: 'onnx_humalis-win-arm64.dll.gz',
        taille: 20180992,
        sha256: '55238e9e37f0ba8ee229a08593f765c3057044ef55040a1b6500b8fc31a13fb9',
        tailleCompressee: 7960064,
        sha256Compresse: '9c278f193cb944ad9bfb95c1328bc836559180d3523feb7784b09482380efe05'
      }
    },
    licences: {
      fichier: 'onnx-LICENCES.txt',
      taille: 366967,
      sha256: 'b2fcf4ebefa3b9c9071c811206d168c893dae51c6b66a8fac945b96032bca6ea'
    }
  },
  textures: {
    sources: '2ea45d0b7ba6c06fe8d9a887ba07c57ff5c9b7e9a3578045304116b1d0a66952',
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
