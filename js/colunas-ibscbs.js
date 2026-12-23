export const COLUNAS = {
  item: {
    titulo: "Item LC 116",
    explicacao: "Item e subitem da lista de serviços da LC 116/2003. São os quatro primeiros dígitos do código de tributação nacional, a tag cTribNac.",
    fontes: ["anexo-viii", "xsd-1.02"]
  },
  nbs: {
    titulo: "NBS",
    explicacao: "Código do serviço na Nomenclatura Brasileira de Serviços, Intangíveis e outras Operações que produzam Variações no Patrimônio, versão 2.0. No XML, é a tag cNBS.",
    fontes: ["anexo-viii", "anexo-i-1.02"]
  },
  indOp: {
    titulo: "indOp",
    explicacao: "Código indicador da operação de fornecimento, a tag cIndOp do XML. Indica o tipo da operação e o local do fornecimento, que define o município de incidência do IBS.",
    fontes: ["anexo-vii", "anexo-i-1.02"]
  },
  atividade: {
    titulo: "Atividade no SN (cAtvSN)",
    explicacao: "Código da atividade no Simples Nacional, conforme a LC 123/2006. No XML, é a tag cAtvSN. IMP indica atividade impeditiva no Simples Nacional.",
    fontes: ["anexo-viii", "anexo-vi"]
  },
  local: {
    titulo: "Local incidência IBS",
    explicacao: "Local da operação, onde o IBS incide, segundo o anexo VIII. Na NFS-e, o código IBGE dele sai na tag cLocalidadeIncid.",
    fontes: ["anexo-viii", "anexo-i-1.02"]
  },
  classificacao: {
    titulo: "cClassTrib",
    explicacao: "Código de classificação tributária do IBS e da CBS, a tag cClassTrib do XML. Os três primeiros dígitos são o CST. Código que a tabela oficial não marca para a NFS-e aparece como fora da NFS-e.",
    fontes: ["cst-cclasstrib", "anexo-i-1.02"]
  },
  nome: {
    titulo: "Nome",
    explicacao: "Nome do cClassTrib na tabela oficial, na forma reduzida quando ela existe. O nome completo está no ícone do código.",
    fontes: ["cst-cclasstrib"]
  },
  naNfse: {
    titulo: "Na NFS-e",
    explicacao: "Diz se a tabela oficial marca o código para uso na NFS-e. A regra E0958 rejeita o código que não vale para prestação de serviços.",
    fontes: ["cst-cclasstrib", "anexo-i-1.02"]
  },
  reducaoIbs: {
    titulo: "Redução do IBS",
    explicacao: "Quanto a alíquota do IBS diminui com o código. 100% é alíquota zero, e o traço indica que não há redução.",
    fontes: ["cst-cclasstrib"]
  },
  reducaoCbs: {
    titulo: "Redução da CBS",
    explicacao: "Quanto a alíquota da CBS diminui com o código. 100% é alíquota zero, e o traço indica que não há redução.",
    fontes: ["cst-cclasstrib"]
  },
  vigencia: {
    titulo: "Vigência",
    explicacao: "Período em que o código vale. Só com a data inicial, a tabela não prevê fim para ele.",
    fontes: ["cst-cclasstrib"]
  },
  tipoOperacao: {
    titulo: "Tipo de operação",
    explicacao: "Tipo da operação que o código representa. A característica e o local do fornecimento estão no ícone do código.",
    fontes: ["anexo-vii", "anexo-c"]
  },
  mudanca: {
    titulo: "No anexo VII",
    explicacao: "O que mudou no código da versão anterior do anexo VII para a atual, com o nome dos campos alterados. Código que só está em outra tabela aparece como fora do anexo VII.",
    fontes: ["anexo-vii", "anexo-vii-anterior"]
  },
  marcaDaNfse: {
    titulo: "Marcado para NFS-e",
    explicacao: "Diz se o anexo VII marca o código para uso na NFS-e, na coluna indNFSe.",
    fontes: ["anexo-vii"]
  },
  anexoC: {
    titulo: "No Anexo C",
    explicacao: "Diz se o código está no Anexo C, a tabela de indOp da documentação de produção. No leiaute 1.01, a regra E0901 exige um código dessa tabela.",
    fontes: ["anexo-c", "anexo-i-1.01"]
  },
  troca: {
    titulo: "Na troca do Anexo I 1.02",
    explicacao: "O Anexo I 1.02 lista os códigos que valem antes e depois da troca da tabela de indOp. O que só vale depois aparece como Entra, e o que deixa de valer, como Sai.",
    fontes: ["anexo-i-1.02"]
  }
};

const COLUNAS_DA_REGRA = {
  "P/S ONEROSA (S/N)": "Diz se a operação é onerosa. A tabela tem dois lados: à esquerda, os códigos da operação onerosa (SIM), e à direita, os da não onerosa (NÃO).",
  "ADQ EXTERIOR (S/N): NÃO": "indOp da operação com adquirente residente ou domiciliado no País.",
  "ADQ EXTERIOR (S/N): SIM": "indOp da operação com adquirente que não é residente nem domiciliado no País."
};

export const colunaDaRegra = (titulo) => ({ titulo, explicacao: COLUNAS_DA_REGRA[titulo], fontes: ["anexo-viii", "anexo-vii"] });
