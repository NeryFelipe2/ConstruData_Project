dcl_settings : default_dcl_settings { audit_level = 1; }

planilha_pv : dialog {
  label = "Planilha - NBR 5626";
  : text_part {
    key = "tit1";
    fixed_width = true;
    width = 103;
  }
  : text_part {
    key = "tit2";
    fixed_width = true;
    width = 103;
  }
  : list_box {
    key = "lst";
    fixed_height = true;
    fixed_width = true;
    height = 20;
    multiple_select = true;
    tabs = "7 14 22 28 33 41 48 55 63 71 78 85 92";
    width = 102;
  }
  : row {
    : button {
      label = "Gripar na tela as conexões e tubos do(s) trecho(s)";
      mnemonic = "M";
      key = "gripar_trecho";
    }
  }
  : row {
    : boxed_row {
      label = "Exportar Planilha";
      : toggle {
        label = "Texto (.TXT)";
        mnemonic = "T";
        key = "gera_txt";
      }
      : toggle {
        label = "Excel (.CSV)";
        mnemonic = "E";
        key = "gera_csv";
      }
      : toggle {
        label = "No desenho";
        mnemonic = "N";
        key = "gera_dwg";
      }
    }
    : boxed_row {
      : toggle {
        label = "Marcar Trechos no desenho";
        mnemonic = "M";
        key = "id_trecho";
      }
    }
    : button {
      label = "Sair";
      mnemonic = "S";
      key = "accept";
      fixed_width = true;
      height = 2.8;
      is_default = true;
      width = 10;
    }
  }
}

dim_bombas_ph : dialog {
  label = "Dimensionamento de Bombas";
  : boxed_column {
    label = "Dados";
    : row {
      : edit_box {
        label = "Vazão (m3/s):";
        mnemonic = "V";
        key = "q";
        edit_width = 7;
      }
      : button {
        label = "Calcular Vazão";
        mnemonic = "V";
        key = "cq";
      }
    }
    : row {
      : edit_box {
        label = "Altura Manométrica de Sucção (m):";
        mnemonic = "A";
        key = "hs";
        edit_width = 6;
      }
      : button {
        label = "Calcular";
        mnemonic = "C";
        key = "chs";
        fixed_width = true;
        width = 12;
      }
    }
    : row {
      : edit_box {
        label = "Altura Manométrica de Recalque (m):";
        mnemonic = "l";
        key = "hr";
        edit_width = 6;
      }
      : button {
        label = "Calcular";
        mnemonic = "u";
        key = "chr";
        fixed_width = true;
        width = 12;
      }
    }
    : row {
      : edit_box {
        label = "Altura Manométrica Total (m):";
        mnemonic = "A";
        key = "ht";
        edit_width = 6;
      }
      : button {
        label = "Calcular";
        mnemonic = "a";
        key = "cht";
        fixed_width = true;
        width = 12;
      }
    }
    : row {
      : edit_box {
        label = "Rendimento do motor (%):";
        mnemonic = "R";
        key = "rend";
        edit_width = 6;
      }
      : spacer {
        fixed_width = true;
        width = 0;
      }
    }
  }
  : boxed_column {
    label = "Resultados";
    : row {
      : button {
        label = "Dimensionar";
        mnemonic = "D";
        key = "dimensionar";
      }
      : button {
        label = "Gerar Memorial";
        mnemonic = "G";
        key = "memorial";
      }
    }
    : text {
      key = "resultado";
      fixed_width = true;
      width = 62;
    }
  }
  ok_only;
}

dim_agpluv_ph : dialog {
  label = "Dimensionamento de Águas Pluviais";
  : boxed_column {
    label = "Dados";
    : row {
      : edit_box {
        label = "Intensidade pluviométrica (mm/h):";
        mnemonic = "I";
        key = "i";
        edit_width = 6;
      }
      : button {
        label = "Tabela ";
        mnemonic = "T";
        key = "ci";
        fixed_width = true;
        width = 13;
      }
    }
    : row {
      : edit_box {
        label = "Área de Contribuição (m2):";
        mnemonic = "C";
        key = "a";
        edit_width = 6;
      }
      : button {
        label = "Calcular";
        mnemonic = "u";
        key = "ca";
        fixed_width = true;
        width = 13;
      }
    }
    : row {
      : edit_box {
        label = "Vazão (L/min):             ";
        mnemonic = "V";
        key = "q";
        edit_width = 6;
      }
      : spacer {
        fixed_width = true;
        width = 0;
      }
    }
    : row {
      : edit_box {
        label = "Coef.Multiplicativo da vazão:";
        mnemonic = "C";
        key = "cmvp";
        edit_width = 6;
      }
      : button {
        label = "Tabela";
        mnemonic = "a";
        key = "tcmvp";
        fixed_width = true;
        width = 13;
      }
    }
    : row {
      : edit_box {
        label = "Coeficiente de rugosidade:";
        mnemonic = "C";
        key = "cr";
        edit_width = 6;
      }
      : button {
        label = "Tabela";
        mnemonic = "T";
        key = "tcr";
        fixed_width = true;
        width = 13;
      }
    }
    : row {
      : text_part {
        label = "Saída da calha:";
      }
      : list_box {
        key = "sc";
        fixed_height = true;
        fixed_width = true;
        height = 3;
        list = "Calha com saída em aresta viva\nCalha com saída em funil";
        width = 27;
      }
      : spacer {
        fixed_width = true;
        width = 11;
      }
    }
    : row {
      : list_box {
        label = "Calha:";
        mnemonic = "C";
        key = "tipo_calha";
        fixed_height = true;
        fixed_width = true;
        height = 3;
        list = "Semi-circular\nRetangular";
        width = 11;
      }
      : column {
        : spacer {
          height = 0.3;
        }
        : text_part {
          label = "Declividade";
          alignment = right;
        }
        : text_part {
          label = "da Calha: ";
          alignment = right;
        }
        : spacer {
          height = 0.3;
        }
      }
      : list_box {
        key = "dc";
        fixed_height = true;
        fixed_width = true;
        height = 4;
        list = "0.5%\n1%\n2%";
        width = 5;
      }
      : column {
        : spacer {
          height = 0.3;
        }
        : text_part {
          label = "Declividade do   ";
          alignment = right;
        }
        : text_part {
          label = "Condutor Horizontal:";
          alignment = right;
        }
        : spacer {
          height = 0.3;
        }
      }
      : list_box {
        key = "dch";
        fixed_height = true;
        fixed_width = true;
        height = 5;
        list = "0.5%\n1%\n2%\n4%";
        width = 5;
      }
    }
  }
  : boxed_column {
    label = "Dimensionar";
    : row {
      : button {
        label = "Dimensionar";
        mnemonic = "D";
        key = "dimensionar";
      }
      : button {
        label = "Gerar Memorial";
        mnemonic = "G";
        key = "memorial";
      }
      : button {
        label = "Sair";
        mnemonic = "S";
        key = "accept";
        is_default = true;
      }
    }
    : text_part {
      key = "txt_res1";
      fixed_width = true;
      width = 62;
    }
    : text_part {
      key = "txt_res2";
      fixed_width = true;
      width = 62;
    }
    : text_part {
      key = "txt_res3";
      fixed_width = true;
      width = 62;
    }
  }
}

dim_t_e : dialog {
  label = "Tanque Séptico e Filtro Anaeróbio";
  : boxed_column {
    label = "Dados";
    : row {
      : column {
        : edit_box {
          label = "Contribuição total de despejos (L/dia):";
          mnemonic = "C";
          key = "NC";
          edit_width = 6;
        }
        : edit_box {
          label = "Contribuição total de Lodo fresco (L/dia):";
          mnemonic = "o";
          key = "Lf";
          edit_width = 6;
        }
      }
      : button {
        label = "Tabela ";
        mnemonic = "T";
        key = "tab_NC";
        fixed_width = true;
        height = 3.3;
        width = 13;
      }
    }
    : row {
      : edit_box {
        label = "Temperatura média do mês mais frio (°C):";
        mnemonic = "T";
        key = "tm";
        edit_width = 6;
      }
      : spacer {
        fixed_width = true;
        width = 13;
      }
    }
    : row {
      : text_part {
        key = "txt_il";
        fixed_width = true;
        width = 44;
      }
      : list_box {
        key = "int_lim";
        value = "0";
        fixed_height = true;
        fixed_width = true;
        height = 6;
        list = "1 ano\n2 anos\n3 anos\n4 anos\n5 anos";
        width = 8;
      }
      : spacer {
        fixed_width = true;
        width = 11;
      }
    }
    : row {
      : list_box {
        key = "gt";
        value = "1";
        fixed_height = true;
        fixed_width = true;
        height = 3;
        list = "Tanque Séptico Retangular\nTanque Séptico Circular";
        width = 25;
      }
      : list_box {
        key = "gf";
        value = "1";
        fixed_height = true;
        fixed_width = true;
        height = 3;
        list = "Filtro Anaeróbio Quadrado\nFiltro Anaeróbio Circular";
        width = 25;
      }
      : spacer {
        fixed_width = true;
        width = 10;
      }
    }
    : row {
      : edit_box {
        label = "(Comprimento/Largura) do Tanque Séptico:";
        mnemonic = "R";
        key = "cslts";
        edit_width = 5;
      }
      : spacer {
        fixed_width = true;
        width = 13;
      }
    }
  }
  : boxed_column {
    label = "Dimensionar";
    : row {
      : button {
        label = "Dimensionar";
        mnemonic = "D";
        key = "dimensionar";
      }
      : button {
        label = "Gerar Memorial";
        mnemonic = "G";
        key = "memorial";
      }
      : button {
        label = "Sair";
        mnemonic = "S";
        key = "accept";
        is_default = true;
      }
    }
    : text_part {
      key = "txt_res1";
      fixed_width = true;
      width = 70;
    }
    : text_part {
      key = "txt_res2";
      fixed_width = true;
      width = 70;
    }
  }
}

dim_sprinkler : dialog {
  label = "Chuveiros Automáticos - Sprinkler";
  : boxed_column {
    label = "Classificação dos riscos de ocupação";
    : popup_list {
      label = "Risco de ocupação:";
      mnemonic = "R";
      key = "lrisco";
      edit_width = 38;
    }
    : list_box {
      key = "ltxt";
      fixed_height = true;
      fixed_width = true;
      height = 10;
      width = 70;
    }
  }
  : boxed_column {
    label = "Dimensionamento";
    : row {
      : edit_box {
        label = "Quantidade  de chuveiros alimentados:";
        mnemonic = "Q";
        key = "qs";
        edit_width = 7;
      }
      : list_box {
        key = "tt";
        fixed_height = true;
        fixed_width = true;
        height = 3;
        list = "Tubo de Aço\nTubo de Cobre";
        width = 15;
      }
    }
    : list_box {
      key = "cd";
      fixed_height = true;
      height = 3;
    }
    : list_box {
      key = "mq370";
      fixed_height = true;
      height = 3;
    }
  }
  : row {
    : boxed_column {
      label = "Resultado";
      fixed_width = true;
      width = 60;
      : text_part {
        key = "resultado";
        width = 58;
      }
    }
    : button {
      label = "Sair";
      mnemonic = "S";
      key = "cancel";
      height = 2;
      is_cancel = true;
    }
  }
}

planilha_gas : dialog {
  label = "Planilha - NBR 13932 / NBR 13933";
  : text_part {
    key = "tit1";
    fixed_width = true;
    width = 103;
  }
  : text_part {
    key = "tit2";
    fixed_width = true;
    width = 103;
  }
  : list_box {
    key = "lst";
    fixed_height = true;
    fixed_width = true;
    height = 20;
    multiple_select = true;
    tabs = "6 13 21 27 32 40 47 54 62 70 77 84 91";
    width = 101;
  }
  : row {
    : button {
      label = "Gripar na tela as conexões e tubos do(s) trecho(s)";
      mnemonic = "M";
      key = "gripar_trecho";
    }
  }
  : row {
    : boxed_row {
      label = "Exportar Planilha";
      : toggle {
        label = "Texto (.TXT)";
        mnemonic = "T";
        key = "gera_txt";
      }
      : toggle {
        label = "Excel (.CSV)";
        mnemonic = "E";
        key = "gera_csv";
      }
      : toggle {
        label = "No desenho";
        mnemonic = "N";
        key = "gera_dwg";
      }
    }
    : boxed_row {
      : toggle {
        label = "Marcar Trechos no desenho";
        mnemonic = "M";
        key = "id_trecho";
      }
    }
    : button {
      label = "Sair";
      mnemonic = "S";
      key = "accept";
      fixed_width = true;
      height = 2.8;
      is_default = true;
      width = 10;
    }
  }
}

area_agpluv_ph : dialog {
  label = "NBR 10844";
  initial_focus = "lst";
  : boxed_column {
    label = "Área de Contribuição";
    : popup_list {
      key = "lst";
      fixed_width = true;
      width = 36;
    }
    : image {
      key = "sld";
      fixed_height = true;
      fixed_width = true;
      height = 10;
      width = 36;
    }
    : text_part {
      label = "Dimensões em (m) e (m2)";
    }
    : row {
      : text_part {
        key = "t1";
        fixed_width = true;
        width = 4;
      }
      : edit_box {
        key = "d1";
        edit_width = 5;
      }
      : spacer {
        fixed_width = true;
        width = 10;
      }
      : text_part {
        key = "t2";
        fixed_width = true;
        width = 4;
      }
      : edit_box {
        key = "d2";
        edit_width = 5;
      }
    }
    : row {
      : text_part {
        key = "t3";
        fixed_width = true;
        width = 4;
      }
      : edit_box {
        key = "d3";
        edit_width = 5;
      }
      : spacer {
        fixed_width = true;
        width = 10;
      }
      : text_part {
        key = "t4";
        fixed_width = true;
        width = 4;
      }
      : edit_box {
        key = "d4";
        edit_width = 5;
      }
    }
    : edit_box {
      label = "Área de contribuição (m2):";
      mnemonic = "Á";
      key = "a";
      edit_width = 5;
    }
  }
  ok_only;
}

planilha_chv : dialog {
  label = "Planilha - NBR 10897";
  : text_part {
    key = "tit1";
    fixed_width = true;
    width = 103;
  }
  : text_part {
    key = "tit2";
    fixed_width = true;
    width = 103;
  }
  : list_box {
    key = "lst";
    fixed_height = true;
    fixed_width = true;
    height = 20;
    multiple_select = true;
    tabs = "7 14 22 28 33 41 48 55 63 71 78 85 92";
    width = 102;
  }
  : row {
    : button {
      label = "Gripar na tela as conexões e tubos do(s) trecho(s)";
      mnemonic = "M";
      key = "gripar_trecho";
    }
  }
  : row {
    : boxed_row {
      label = "Exportar Planilha";
      : toggle {
        label = "Texto (.TXT)";
        mnemonic = "T";
        key = "gera_txt";
      }
      : toggle {
        label = "Excel (.CSV)";
        mnemonic = "E";
        key = "gera_csv";
      }
      : toggle {
        label = "No desenho";
        mnemonic = "N";
        key = "gera_dwg";
      }
    }
    : boxed_row {
      : toggle {
        label = "Marcar Trechos no desenho";
        mnemonic = "M";
        key = "id_trecho";
      }
    }
    : button {
      label = "Sair";
      mnemonic = "S";
      key = "accept";
      fixed_width = true;
      height = 2.8;
      is_default = true;
      width = 10;
    }
  }
}

