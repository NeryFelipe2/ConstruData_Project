dcl_settings : default_dcl_settings { audit_level = 1; }

conf_ph : dialog {
  label = "Gerenciamento de Projetos";
  initial_focus = "opn_prj";
  : boxed_column {
    label = "Projeto Atual";
    : row {
      : button {
        label = "Abrir Projeto";
        mnemonic = "A";
        key = "opn_prj";
      }
      : button {
        label = "Novo Projeto";
        mnemonic = "N";
        key = "new_prj";
      }
      : button {
        label = "Gravar Projeto";
        mnemonic = "G";
        key = "sav_prj";
      }
      : button {
        label = "Alterar Pasta";
        mnemonic = "t";
        key = "dir_prj";
      }
    }
    : row {
      : text_part {
        label = "Projeto:";
        alignment = left;
        fixed_width = true;
        width = 9;
      }
      : text_part {
        key = "nom_prj";
        alignment = left;
        width = 64;
      }
    }
    : boxed_column {
      label = "Pranchas";
      : row {
        : popup_list {
          label = "Prancha:";
          mnemonic = "P";
          key = "pvt_prj";
          edit_width = 35;
        }
        : edit_box {
          label = "Repetições:";
          mnemonic = "R";
          key = "rep_pvt_prj";
          value = "1";
          edit_width = 3;
        }
      }
      : row {
        : edit_box {
          label = "Escala:";
          mnemonic = "E";
          key = "esc_pvt_prj";
          value = "50";
          edit_width = 4;
        }
        spacer_1;
        : popup_list {
          label = "Unidade:";
          mnemonic = "U";
          key = "und_pvt_prj";
          value = "1";
          edit_width = 4;
          list = "mm\ncm\nm";
        }
        spacer_1;
        : popup_list {
          label = "Padrão de Folha:";
          mnemonic = "F";
          key = "flh_pvt_prj";
          value = "3";
          edit_width = 14;
          list = "A4\nA3\nA2\nA1\nA1L\nA0";
        }
      }
      : spacer {
      }
      : row {
        : button {
          label = "Abrir";
          mnemonic = "A";
          key = "opn_pvt_prj";
          fixed_width = true;
          width = 13;
        }
        : button {
          label = "Adicionar";
          mnemonic = "d";
          key = "add_pvt_prj";
          fixed_width = true;
          width = 13;
        }
        : button {
          label = "Apagar";
          mnemonic = "p";
          key = "del_pvt_prj";
          fixed_width = true;
          width = 13;
        }
        : button {
          label = "Gravar";
          mnemonic = "G";
          key = "sav_pvt_prj";
          fixed_width = true;
          width = 13;
        }
        : button {
          label = "Ver";
          mnemonic = "V";
          key = "ver_pvt_prj";
          width = 11;
        }
      }
    }
  }
  : button {
    label = "Sair";
    mnemonic = "S";
    key = "sair";
    alignment = centered;
    fixed_width = true;
    is_default = true;
    width = 20;
  }
}

aux_des_ph : dialog {
  label = "Configuração";
  initial_focus = "escala";
  : boxed_column {
    : toggle {
      label = "Cursor Girado";
      mnemonic = "G";
      key = "cur_gir";
      alignment = centered;
      fixed_width = true;
    }
    : edit_box {
      label = "Escala de Desenho:";
      mnemonic = "E";
      key = "escala";
      alignment = centered;
      edit_width = 5;
      fixed_width = true;
    }
  }
  : boxed_column {
    label = "Parâmetros Gerais";
    : button {
      label = "Configurações Avançadas";
      mnemonic = "C";
      key = "parametros";
    }
    : button {
      label = "Parâmetros deste DWG";
      mnemonic = "P";
      key = "chg_par_dwg";
    }
    : button {
      label = "Layers";
      mnemonic = "L";
      key = "layers";
    }
    : button {
      label = "Altura dos textos";
      mnemonic = "A";
      key = "defalttxt";
    }
    : button {
      label = "Configurar Atalhos";
      mnemonic = "o";
      key = "cfg_shortcut";
    }
    : button {
      label = "Perfil de Utilização";
      mnemonic = "U";
      key = "perfil_utz";
    }
  }
  : boxed_column {
    label = "Parâmetros de Projeto";
    : button {
      label = "Parâmetros de Projeto";
      mnemonic = "m";
      key = "param_prj";
    }
  }
  : button {
    label = "Sair";
    mnemonic = "S";
    key = "cancel";
    alignment = centered;
    fixed_width = true;
    is_cancel = true;
    width = 13;
  }
}

aux_des_lnh_ph : dialog {
  label = "Auxílio Desenho";
  : row {
    : column {
      : boxed_radio_column {
        label = "Cursor";
        : radio_button {
          label = "Normal";
          mnemonic = "N";
          key = "cur_0";
        }
        : radio_button {
          label = "Isométrico";
          mnemonic = "I";
          key = "cur_1";
        }
      }
      : toggle {
        label = "OrthoMode";
        mnemonic = "O";
        key = "orthomode";
      }
      : toggle {
        label = "BlipMode";
        mnemonic = "B";
        key = "blipmode";
      }
    }
    : boxed_radio_column {
      label = "Isométrico";
      mnemonic = "I";
      : radio_button {
        label = "Topo";
        mnemonic = "T";
        key = "iso_1";
      }
      : radio_button {
        label = "Esquerda";
        mnemonic = "E";
        key = "iso_0";
      }
      : radio_button {
        label = "Direita";
        mnemonic = "D";
        key = "iso_2";
      }
    }
  }
  : boxed_column {
    label = "Girar Cursor";
    key = "grp_giro";
    : radio_button {
      label = "Ortogonal ao último segmento";
      mnemonic = "O";
      key = "giro90";
    }
    : radio_button {
      label = "45 graus do último segmento";
      mnemonic = "4";
      key = "giro45";
    }
    : radio_button {
      label = "Nenhum Giro";
      mnemonic = "N";
      key = "giro0";
    }
  }
  : button {
    label = "Encontrar ponto de curva";
    mnemonic = "a";
    key = "get_pt_curva";
  }
  : button {
    label = "Sair";
    mnemonic = "S";
    key = "cancel";
    alignment = centered;
    fixed_width = true;
    is_cancel = true;
    width = 13;
  }
}

dlg_add_cnx_par : dialog {
  label = "Incluir Ponto";
  key = "label";
  initial_focus = "nom_cnx";
  : text_part {
    label = "Material: ";
    key = "tip_mat";
    fixed_width = true;
    width = 93;
  }
  : row {
    : edit_box {
      label = "Descrição:";
      mnemonic = "D";
      key = "nom_cnx";
      edit_width = 28;
    }
    : spacer {
    }
    : edit_box {
      label = "Código:";
      mnemonic = "C";
      key = "cod_cnx";
      edit_width = 25;
    }
  }
  : boxed_column {
    label = "Layer";
    mnemonic = "L";
    : row {
      : spacer {
      }
      : edit_box {
        label = "Layer para a inserção do Ponto em Tamanho Real:";
        mnemonic = "L";
        key = "lay_det";
        edit_width = 23;
      }
    }
    : row {
      : spacer {
      }
      : edit_box {
        label = "Layer para a inserção do Símbolo do Ponto:";
        mnemonic = "y";
        key = "lay_uni";
        edit_width = 23;
      }
    }
  }
  : boxed_column {
    label = "Identificação:";
    : list_box {
      label = "Tipo     Função Inteiro Decimal  Prefixo                             Sufixo                              Exemplo";
      mnemonic = "T";
      key = "lst_ident";
      fixed_height = true;
      fixed_width = true;
      height = 7;
      list = "Número\t1\t0\t3\tP.V. \tS\tExemplo";
      tabs = "10 15 20 25 45 65";
      width = 90;
    }
    : row {
      : button {
        label = "Adicionar";
        mnemonic = "A";
        key = "add_ident";
      }
      : button {
        label = "Modificar";
        mnemonic = "M";
        key = "edt_ident";
      }
      : button {
        label = "Excluir";
        mnemonic = "x";
        key = "del_ident";
      }
      : button {
        label = "Mover (cima)";
        mnemonic = "v";
        key = "up_ident";
      }
      : button {
        label = "Mover (baixo)";
        mnemonic = "r";
        key = "dn_ident";
      }
    }
  }
  : boxed_row {
    label = "Rotação";
    : toggle {
      label = "Permitir Rotacionar o Símbolo";
      mnemonic = "S";
      key = "rot_simbolo";
    }
    : toggle {
      label = "Identificação Rotacionada";
      mnemonic = "I";
      key = "rot_ident";
    }
  }
  : boxed_column {
    label = "3D";
    : button {
      label = "Como criar os desenhos 3D";
      mnemonic = "3";
      key = "help3D";
    }
    : row {
      : edit_box {
        label = "Desenho 3D:";
        mnemonic = "h";
        key = "dwg3d";
      }
      : button {
        label = "Procurar";
        mnemonic = "P";
        key = "browse_3D";
        fixed_width = true;
        width = 10;
      }
    }
  }
  : row {
    : spacer {
    }
    : button {
      label = "Ok";
      mnemonic = "O";
      key = "ok_add_cnx_par";
      fixed_width = true;
      is_default = true;
      width = 14;
    }
    : button {
      label = "Cancelar";
      mnemonic = "C";
      key = "cancel_add_cnx_par";
      fixed_width = true;
      width = 14;
    }
    : spacer {
    }
  }
}

add_pvt_prj : dialog {
  label = "Adicionar prancha ao projeto";
  initial_focus = "nom_pvt_prj";
  : boxed_column {
    : row {
      : edit_box {
        label = "Nome da Prancha:";
        mnemonic = "N";
        key = "nom_pvt_prj";
        value = "Prancha 01";
        edit_width = 30;
      }
      : edit_box {
        label = "Repetições:";
        mnemonic = "R";
        key = "rep_pvt_prj";
        value = "1";
        edit_width = 3;
      }
    }
    : spacer {
    }
    : row {
      : edit_box {
        label = "Escala:";
        mnemonic = "E";
        key = "esc_pvt_prj";
        value = "50";
        edit_width = 5;
      }
      spacer_1;
      : popup_list {
        label = "Unidade:";
        mnemonic = "U";
        key = "und_pvt_prj";
        value = "1";
        edit_width = 4;
        list = "mm\ncm\nm";
      }
      spacer_1;
      : popup_list {
        label = "Padrão de Folha:";
        mnemonic = "F";
        key = "flh_pvt_prj";
        value = "3";
        edit_width = 14;
        list = "A4\nA3\nA2\nA1\nA1L\nA0";
      }
    }
    : spacer {
    }
    : spacer {
    }
  }
  : row {
    spacer_1;
    : button {
      label = "Adicionar";
      mnemonic = "A";
      key = "add_pvt_prj";
      fixed_width = true;
      is_default = true;
      width = 15;
    }
    : button {
      label = "Cancelar";
      mnemonic = "C";
      key = "cancel";
      action = "(done_dialog 0)";
      fixed_width = true;
      is_cancel = true;
      width = 15;
    }
    spacer_1;
  }
}

dlg_edt_mat_par : dialog {
  label = "Editar Materiais";
  : boxed_column {
    label = "Materiais";
    mnemonic = "M";
    : popup_list {
      label = "Material:";
      mnemonic = "M";
      key = "lst_mat";
      edit_width = 30;
    }
    : row {
      : button {
        label = "Adicionar Material";
        mnemonic = "A";
        key = "add_mat";
      }
      : button {
        label = "Remover Material";
        mnemonic = "R";
        key = "del_mat";
      }
    }
    : boxed_row {
      label = "Diâmetros do Material";
      mnemonic = "B";
      : column {
        spacer_1;
        : button {
          label = "Adicionar Diâmetro";
          mnemonic = "d";
          key = "add_bit_mat";
        }
        : button {
          label = "Remover Diâmetro";
          mnemonic = "R";
          key = "del_bit_mat";
        }
        : button {
          label = "Alterar Diâmetro";
          mnemonic = "l";
          key = "edt_bit_mat";
        }
      }
      : list_box {
        label = "Diâmetros do Material:";
        mnemonic = "B";
        key = "lst_bit_mat";
        height = 6;
        width = 18;
      }
    }
  }
  : row {
    : spacer {
      fixed_width = true;
      width = 3;
    }
    : button {
      label = "Ok";
      mnemonic = "O";
      key = "accept";
      fixed_width = true;
      is_default = true;
      width = 14;
    }
    : button {
      label = "Cancelar";
      mnemonic = "C";
      key = "cancel";
      fixed_width = true;
      is_cancel = true;
      width = 14;
    }
    : spacer {
      fixed_width = true;
      width = 3;
    }
  }
}

dlg_add_tub_par : dialog {
  label = "Incluir Tubo";
  key = "label";
  initial_focus = "nom_tub";
  : text_part {
    label = "Material:";
    key = "tip_mat";
    fixed_width = true;
    width = 66;
  }
  : edit_box {
    label = "Nome do Tubo:";
    mnemonic = "N";
    key = "nom_tub";
    edit_width = 40;
  }
  : edit_box {
    label = "Layer do Tubo:";
    mnemonic = "y";
    key = "lay_det";
    edit_limit = 255;
    edit_width = 40;
  }
  : row {
    : column {
      : boxed_column {
        label = "Parâmetros";
        : popup_list {
          label = "Listagem:";
          mnemonic = "L";
          key = "tip_tub";
          edit_width = 10;
          list = "em tubos\nem metros\n ";
        }
        : edit_box {
          label = "Comp.do tubo(m)";
          mnemonic = "C";
          key = "cmp_tub";
          edit_width = 4;
        }
        : popup_list {
          label = "Tipo:";
          mnemonic = "T";
          key = "ext_tub";
          edit_width = 13;
          list = "Ponta e Bolsa\nPonta e Ponta\nBolsa e Bolsa\n ";
        }
        : edit_box {
          label = "Rugosidade:";
          mnemonic = "g";
          key = "coef_rug";
          edit_width = 4;
        }
        : edit_box {
          label = "Coef.Velocidade";
          mnemonic = "C";
          key = "coef_vel";
          edit_width = 4;
        }
      }
    }
    : boxed_row {
      label = "Diâmetros";
      : column {
        : spacer {
        }
        : button {
          label = "Adicionar >";
          mnemonic = "A";
          key = "add_bit_tub";
          fixed_width = true;
          width = 15;
        }
        : button {
          label = "Remover <";
          mnemonic = "R";
          key = "del_bit_tub";
          fixed_width = true;
          width = 10;
        }
        : button {
          label = "Modificar";
          mnemonic = "i";
          key = "edt_bit_tub";
        }
        : button {
          label = "Mover /\\";
          mnemonic = "M";
          key = "mov_up_bit_tub";
          alignment = right;
          fixed_width = true;
          width = 10;
        }
        : button {
          label = "Mover \\/";
          mnemonic = "o";
          key = "mov_dn_bit_tub";
          alignment = right;
          fixed_width = true;
          width = 10;
        }
      }
      : list_box {
        label = "Diâmetros:";
        mnemonic = "D";
        key = "lst_bit_tub";
        fixed_height = true;
        fixed_width = true;
        height = 9;
        width = 15;
      }
    }
  }
  : row {
    : spacer {
      width = 10;
    }
    : button {
      label = "Ok";
      mnemonic = "O";
      key = "ok_add_tub_par";
      fixed_width = true;
      is_default = true;
      width = 14;
    }
    : button {
      label = "Cancelar";
      mnemonic = "C";
      key = "cancel_add_tub_par";
      fixed_width = true;
      is_cancel = true;
      width = 14;
    }
    : spacer {
      width = 10;
    }
  }
}

prop_cnx_ph : dialog {
  label = "Propriedades da Conexão";
  : boxed_column {
    label = "Propriedades da Conexão";
    mnemonic = "P";
    : text_part {
      label = "Material:";
      key = "tip_mat";
      width = 50;
    }
    : edit_box {
      label = "Nome:";
      mnemonic = "C";
      key = "nom_cnx";
      edit_width = 42;
    }
    : row {
      : popup_list {
        label = "Dimensão:";
        mnemonic = "D";
        key = "bit1_cnx";
        edit_width = 8;
      }
      : popup_list {
        label = "x";
        key = "bit2_cnx";
        edit_width = 8;
      }
      : popup_list {
        label = "x";
        key = "bit3_cnx";
        edit_width = 8;
      }
    }
    : row {
      : spacer {
        fixed_width = true;
        width = 10;
      }
      : popup_list {
        label = "Representação no projeto:";
        mnemonic = "T";
        key = "tip_cnx";
        value = "1";
        edit_width = 10;
        list = "Detalhado\nUnifilar";
      }
    }
    : row {
      : spacer {
        fixed_width = true;
        width = 1;
      }
      : edit_box {
        label = "Comprimento equivalente principal (m):";
        mnemonic = "a";
        key = "ceq_cnx";
        edit_width = 6;
      }
    }
    : row {
      : edit_box {
        label = "Comprimento equivalente secundário (m):";
        mnemonic = "C";
        key = "ceq2_cnx";
        edit_width = 6;
      }
    }
  }
  : row {
    : spacer {
      width = 5;
    }
    : button {
      label = "Modificar";
      mnemonic = "M";
      key = "accept";
      fixed_width = true;
      is_default = true;
      width = 13;
    }
    : button {
      label = "Cancelar";
      mnemonic = "C";
      key = "cancel";
      fixed_width = true;
      is_cancel = true;
      width = 13;
    }
    : spacer {
      width = 5;
    }
  }
}

prop_tub_ph : dialog {
  label = "Propriedades do Tubo";
  : boxed_column {
    : text_part {
      label = "Material:";
      key = "tip_mat";
      width = 50;
    }
    : row {
      : edit_box {
        label = "Nome";
        mnemonic = "N";
        key = "nom_tub";
        edit_width = 24;
      }
      : popup_list {
        label = "Dimensão:";
        mnemonic = "D";
        key = "bit_tub";
        edit_width = 8;
      }
    }
    : row {
      : popup_list {
        label = "Comprimento";
        mnemonic = "C";
        key = "fix_cmp";
        edit_width = 11;
        list = "do desenho\nfixo";
      }
      : text_part {
        label = "Comprimento (cm):";
        key = "txt_cmp";
        width = 17;
      }
      : edit_box {
        key = "val_cmp";
        edit_width = 5;
      }
    }
    : row {
      : popup_list {
        label = "Listagem:";
        mnemonic = "L";
        key = "tip_tub";
        edit_width = 10;
        list = "em tubos\nem metros";
      }
      : popup_list {
        label = "Tipo:";
        mnemonic = "T";
        key = "ext_tub";
        edit_width = 13;
        list = "Ponta e Bolsa\nPonta e Ponta\nBolsa e Bolsa";
      }
    }
    : row {
      : spacer {
        width = 25;
      }
      : popup_list {
        label = "Representação:";
        mnemonic = "R";
        key = "esq_tub";
        edit_width = 10;
        list = "Detalhado\nUnifilar";
      }
    }
    : row {
      : spacer {
        width = 12;
      }
      : edit_box {
        label = "Comprimento de cada barra (m):";
        mnemonic = "C";
        key = "cmp_tub";
        edit_width = 4;
      }
    }
    : row {
      : spacer {
        width = 8;
      }
      : edit_box {
        label = "Rugosidade:";
        mnemonic = "R";
        key = "coef_rug";
        edit_width = 4;
      }
      : edit_box {
        label = "Coef.Velocidade:";
        mnemonic = "C";
        key = "coef_vel";
        edit_width = 4;
      }
    }
    : row {
      : spacer {
        width = 20;
      }
      : popup_list {
        label = "Alterar Items Acoplados:";
        mnemonic = "A";
        key = "chg_pcs";
        edit_width = 6;
        list = "Não\nSim";
      }
    }
    : row {
      : spacer {
      }
      : edit_box {
        label = "Tubo acima do fundo do poço origem:";
        mnemonic = "T";
        key = "z1";
        edit_width = 8;
      }
    }
    : row {
      : spacer {
      }
      : edit_box {
        label = "Tubo acima do fundo do poço destino:";
        mnemonic = "T";
        key = "z2";
        edit_width = 8;
      }
    }
    : row {
      : spacer {
      }
      : list_box {
        key = "ver_poco";
        fixed_height = true;
        fixed_width = true;
        height = 3;
        list = "(Nenhum)\nGripar Poço de Origem\nGripar Poço de Destino";
        width = 25;
      }
    }
    : row {
      : spacer {
        width = 8;
      }
      : edit_box {
        label = "Nome da Rua:";
        mnemonic = "N";
        key = "rua_nome";
        edit_width = 30;
      }
    }
    : row {
      : spacer {
        width = 26;
      }
      : edit_box {
        label = "Número do Trecho:";
        mnemonic = "N";
        key = "num_trecho";
        edit_width = 6;
      }
    }
  }
  : row {
    : spacer {
      width = 5;
    }
    : button {
      label = "Modificar";
      mnemonic = "M";
      key = "accept";
      fixed_width = true;
      is_default = true;
      width = 13;
    }
    : button {
      label = "Cancelar";
      mnemonic = "C";
      key = "cancel";
      fixed_width = true;
      is_cancel = true;
      width = 13;
    }
    : spacer {
      width = 5;
    }
  }
}

dlg_par_ph : dialog {
  label = "Configurações";
  initial_focus = "nc";
  : boxed_column {
    : row {
      : boxed_column {
        label = "Pontos";
        : button {
          label = "Criar";
          key = "nc";
        }
        : button {
          label = "Modificar";
          key = "mc";
        }
        : button {
          label = "Excluir";
          key = "ec";
        }
        : button {
          label = "Copiar";
          mnemonic = "o";
          key = "cc";
        }
      }
      : boxed_column {
        label = "Tubos";
        : button {
          label = "Criar";
          key = "nt";
        }
        : button {
          label = "Modificar";
          key = "mt";
        }
        : button {
          label = "Excluir";
          key = "et";
        }
      }
      : boxed_column {
        label = "Agrupamento";
        : button {
          label = "Criar";
          key = "na";
        }
        : button {
          label = "Modificar";
          key = "ma";
        }
        : button {
          label = "Excluir";
          key = "ea";
        }
      }
    }
    : button {
      label = "Editar Materiais";
      mnemonic = "E";
      key = "em";
    }
    : button {
      label = "Cadastro de Peças Acessórias";
      mnemonic = "C";
      key = "cad_pcs";
    }
  }
  : button {
    label = "Sair";
    mnemonic = "S";
    key = "cancel";
    alignment = centered;
    fixed_width = true;
    is_cancel = true;
    width = 13;
  }
}

dlg_add_cjt_par : dialog {
  label = "Incluir Agrupamento";
  key = "label";
  initial_focus = "des_cjt";
  : text_part {
    label = "Material: ";
    key = "tip_mat";
    fixed_width = true;
    width = 53;
  }
  : text_part {
    label = "Agrupamento: ";
    key = "nom_cjt";
    fixed_width = true;
    width = 53;
  }
  : boxed_column {
    label = "Layer do Agrupamento";
    : edit_box {
      label = "Layer:";
      mnemonic = "L";
      key = "lay_cjt";
      edit_width = 39;
    }
  }
  : boxed_row {
    label = "Variações";
    : column {
      : boxed_column {
        label = "Diâmetros:";
        : popup_list {
          label = "Principal:";
          mnemonic = "P";
          key = "bit1_cjt";
          edit_width = 8;
        }
        : popup_list {
          label = "Auxiliar 1:";
          mnemonic = "u";
          key = "bit2_cjt";
          edit_width = 8;
        }
        : popup_list {
          label = "Auxiliar 2:";
          mnemonic = "x";
          key = "bit3_cjt";
          edit_width = 8;
        }
      }
      : button {
        label = "Adicionar >";
        mnemonic = "A";
        key = "add_dim_cjt";
        alignment = right;
        fixed_width = true;
        width = 11;
      }
      : button {
        label = "Remover <";
        mnemonic = "R";
        key = "del_dim_cjt";
        alignment = right;
        fixed_width = true;
        width = 11;
      }
    }
    : list_box {
      label = "Variações:";
      mnemonic = "V";
      key = "lst_dim_cjt";
      fixed_height = true;
      fixed_width = true;
      height = 11;
      tabs = "21";
      width = 22;
    }
  }
  : row {
    : spacer {
      width = 10;
    }
    : button {
      label = "Ok";
      mnemonic = "O";
      key = "ok_add_cjt_par";
      fixed_width = true;
      is_default = true;
      width = 14;
    }
    : button {
      label = "Cancelar";
      mnemonic = "C";
      key = "cancel_add_cjt_par";
      fixed_width = true;
      width = 14;
    }
    : spacer {
      width = 10;
    }
  }
}

