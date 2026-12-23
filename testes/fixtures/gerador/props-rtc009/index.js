const modosDoTeste = { 1: "1", 5: "0" };

exports.getIbsCbsProps = (grupoDoTeste, { versaoEsquema }) => ({
  MunicipioImovel: versaoEsquema === "RTC009" ? grupoDoTeste.imovel.municipio : grupoDoTeste.imovel.endereco?.cep
});

exports.getMoveisProps = (bemDoTeste) => ({ DescricaoBem: bemDoTeste.descricao });

exports.getServicoProps = (servicoDoTeste, { versaoEsquema }) => {
  const { exterior, valor } = servicoDoTeste;
  const comNt009 = versaoEsquema === "RTC009";
  return {
    NumeroDeclaracao: comNt009 ? exterior.numeroNovo : exterior.numeroAntigo,
    ModoExterior: comNt009 ? exterior.modo : modosDoTeste[exterior.modo] || "",
    ReducaoServico: valor?.reducoes || ""
  };
};
