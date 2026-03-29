from pathlib import Path

import geopandas as gpd
import numpy as np
import pytest
from shapely.geometry import LineString, Point

import ler_dxf_gdal as dxfmod


def _gdf(rows):
    return gpd.GeoDataFrame(rows, geometry="geometry", crs="EPSG:31983")


def test_rejeita_dxf_sem_assinatura_prosane(monkeypatch, tmp_path):
    gdf = _gdf(
        [
            {
                "Layer": "AVT-C3-PRF-TUBULACAO 3D -TUBOS",
                "Text": None,
                "geometry": LineString([(0, 0), (12, 0)]),
            }
        ]
    )
    monkeypatch.setattr(dxfmod.gpd, "read_file", lambda *args, **kwargs: gdf)

    arquivo = tmp_path / "bim_export.dxf"
    arquivo.write_text("0\nEOF\n", encoding="utf-8")

    with pytest.raises(ValueError, match="evitar tubos/PVs inventados"):
        dxfmod.ler_dxf_gdal(str(arquivo))


def test_rejeita_quando_topologia_zera_sem_fallback(monkeypatch, tmp_path):
    gdf = _gdf(
        [
            {
                "Layer": "TUBO_PVC",
                "Text": None,
                "geometry": LineString([(0, 0), (20, 0)]),
            },
            {
                "Layer": "PS_PONTOS_IDENTIFICACAO_TXT",
                "Text": "PV 01",
                "geometry": Point(0, 200000),
            },
            {
                "Layer": "PS_PONTOS_IDENTIFICACAO_TXT",
                "Text": "C.T. 10.00",
                "geometry": Point(0, 199995),
            },
            {
                "Layer": "PS_PONTOS_IDENTIFICACAO_TXT",
                "Text": "P.F. 1.00",
                "geometry": Point(0, 199990),
            },
            {
                "Layer": "PS_PONTOS_IDENTIFICACAO_TXT",
                "Text": "C.F. 9.00",
                "geometry": Point(0, 199985),
            },
        ]
    )
    monkeypatch.setattr(dxfmod.gpd, "read_file", lambda *args, **kwargs: gdf)

    arquivo = tmp_path / "prosane_invalido.dxf"
    arquivo.write_text("0\nEOF\n", encoding="utf-8")

    with pytest.raises(ValueError, match="evitar tubos/PVs inventados"):
        dxfmod.ler_dxf_gdal(str(arquivo))


def test_rejeita_ps_pontos_apenas_em_coordenada_local_de_perfil(monkeypatch, tmp_path):
    gdf = _gdf(
        [
            {
                "Layer": "TUBO_PVC",
                "Text": None,
                "geometry": LineString([(360000, 7350000), (360020, 7350000)]),
            },
            {
                "Layer": "PS_PONTOS_IDENTIFICACAO_TXT",
                "Text": "P.I. 02",
                "geometry": Point(5.1, 78.0),
            },
            {
                "Layer": "PS_PONTOS_IDENTIFICACAO_TXT",
                "Text": "C.T. 11.295",
                "geometry": Point(5.1, 73.0),
            },
            {
                "Layer": "PS_PONTOS_IDENTIFICACAO_TXT",
                "Text": "C.F. 10.695",
                "geometry": Point(5.1, 68.0),
            },
            {
                "Layer": "PS_PONTOS_IDENTIFICACAO_TXT",
                "Text": "P.F. 0.60",
                "geometry": Point(5.1, 63.0),
            },
        ]
    )
    monkeypatch.setattr(dxfmod.gpd, "read_file", lambda *args, **kwargs: gdf)

    arquivo = tmp_path / "prosane_perfil_local.dxf"
    arquivo.write_text("0\nEOF\n", encoding="utf-8")

    with pytest.raises(ValueError, match="coordenadas locais/perfil"):
        dxfmod.ler_dxf_gdal(str(arquivo))


def test_base_pv_name_preserva_numero_real_e_remove_sufixo_artificial():
    assert dxfmod._base_pv_name("PV_24") == "PV_24"
    assert dxfmod._base_pv_name("PI_53") == "PI_53"
    assert dxfmod._base_pv_name("PV_24_2") == "PV_24"
    assert dxfmod._base_pv_name("PI_53_3") == "PI_53"


def test_seleciona_candidato_mais_aderente_a_endpoints():
    pvs_txt = {
        "PI_53": {"x_txt": 0.0, "y_txt": 0.0, "ct": 10.0, "cf": 9.4, "prof": 0.6},
        "PI_53_2": {"x_txt": 100.0, "y_txt": 100.0, "ct": 20.0, "cf": 19.4, "prof": 0.6},
        "PI_53_3": {"x_txt": 103.0, "y_txt": 99.0, "ct": 21.0, "cf": 20.4, "prof": 0.6},
        "PV_01": {"x_txt": 10.0, "y_txt": 10.0, "ct": 5.0, "cf": 4.0, "prof": 1.0},
    }
    ep_arr = np.array(
        [
            [99.5, 100.5],
            [100.5, 99.5],
            [102.0, 101.0],
            [10.2, 10.1],
        ]
    )

    escolhidos = dxfmod._selecionar_pvs_por_nome_base(pvs_txt, ep_arr, score_tol=5.0)

    assert set(escolhidos) == {"PI_53", "PV_01"}
    assert escolhidos["PI_53"]["_source_name"] == "PI_53_2"
    assert escolhidos["PI_53"]["x_txt"] == pytest.approx(100.0)
    assert escolhidos["PV_01"]["_source_name"] == "PV_01"


def test_extrai_ancora_ps_pontos_por_lider():
    gdf = _gdf(
        [
            {
                "Layer": "PS_PONTOS_IDENTIFICACAO_LIN",
                "Text": None,
                "geometry": LineString([(10.5, 10.2), (20.0, 10.0)]),
            },
            {
                "Layer": "PS_PONTOS_IDENTIFICACAO_LIN",
                "Text": None,
                "geometry": LineString([(100.0, 100.0), (110.0, 110.0)]),
            },
        ]
    )
    pvs_txt = {
        "PV_10": {
            "x_txt": 10.0,
            "y_txt": 10.0,
            "ct": 5.0,
            "cf": 4.0,
            "prof": 1.0,
            "text_points": [(10.0, 10.0), (10.0, 9.0)],
        }
    }
    ep_arr = np.array([[20.2, 9.9], [200.0, 200.0]])

    anchors = dxfmod._extrair_ancoras_ps_pontos(gdf, pvs_txt, ep_arr)

    assert set(anchors) == {"PV_10"}
    assert anchors["PV_10"]["x_anchor"] == pytest.approx(20.0)
    assert anchors["PV_10"]["y_anchor"] == pytest.approx(10.0)
    assert anchors["PV_10"]["text_dist"] < 1.0
    assert anchors["PV_10"]["endpoint_dist"] < 1.0


def test_seleciona_candidato_com_ancora_confiavel():
    pvs_txt = {
        "PI_53": {"x_txt": 0.0, "y_txt": 0.0, "ct": 10.0, "cf": 9.4, "prof": 0.6},
        "PI_53_2": {"x_txt": 100.0, "y_txt": 100.0, "ct": 20.0, "cf": 19.4, "prof": 0.6},
    }
    ep_arr = np.array(
        [
            [100.5, 99.5],
            [99.0, 100.5],
            [101.0, 100.0],
        ]
    )
    anchors = {
        "PI_53_2": {
            "x_anchor": 100.1,
            "y_anchor": 100.0,
            "text_dist": 0.8,
            "endpoint_dist": 0.5,
        }
    }

    escolhidos = dxfmod._selecionar_pvs_por_nome_base(pvs_txt, ep_arr, anchors_by_name=anchors)

    assert set(escolhidos) == {"PI_53"}
    assert escolhidos["PI_53"]["_source_name"] == "PI_53_2"
    assert escolhidos["PI_53"]["x_anchor"] == pytest.approx(100.1)
    assert escolhidos["PI_53"]["y_anchor"] == pytest.approx(100.0)
