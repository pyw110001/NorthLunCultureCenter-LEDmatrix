"""Photographic coverage and background suppression for reviewed luminous rims."""
import cv2
import numpy as np


def ramp(value, lo, hi):
    t=np.clip((value-lo)/(hi-lo),0,1)
    return t*t*(3-2*t)


def refine_edges(rgb, alpha, aperture, regions, sx, sy):
    h,w=alpha.shape
    bands=np.zeros((h,w),np.uint8)
    for region in regions:
        points=np.round(np.array(region['polyline'])*[sx,sy]).astype(np.int32)
        cv2.polylines(bands,[points],False,255,max(1,round(region['bandWidth']*sx)),cv2.LINE_AA)
    bands=np.minimum(bands,aperture)
    luminance=cv2.cvtColor(rgb,cv2.COLOR_RGB2GRAY).astype(np.float32)
    cool=ramp(rgb[:,:,2].astype(np.float32)-rgb[:,:,0]*0.75,-3,16)
    # Opaque core and photographic anti-aliasing at the actual roof/end pixels.
    emission=ramp(luminance,45,155)*cool*(bands.astype(np.float32)/255)
    result=np.maximum(alpha,np.round(emission*255).astype(np.uint8))
    # A separate, slightly wider cleanup removes the photographed white light.
    # Merely adding an alpha rim leaves screen blending white over white.
    cleanup=ramp(luminance,40,125)*cool*(bands.astype(np.float32)/255)
    cleanup=cv2.dilate(cleanup,np.ones((3,3),np.uint8))
    return result,cleanup
