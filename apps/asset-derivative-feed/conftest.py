"""The feed runs beside asset-price-loader's modules in its image (deploy.sh); here they are read from their folder."""
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "asset-price-loader")))
